"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/server";
import { profileSchema, reportSchema } from "@/lib/validations";
import type { FormState } from "@/types/forms";

const id = z.uuid();
const FAILED = "Action impossible.";

// Chaque action revérifie la session ; les droits sur les données sont appliqués par RLS.
export async function relationAction(
  kind: "request" | "accept" | "cancel" | "remove" | "block" | "unblock" | "message",
  target: string,
): Promise<{ error: string } | void> {
  const value = id.parse(target);
  const { supabase, user } = await requireUser();
  const pair = [user.id, value].sort();

  if (kind === "message") {
    const { data, error } = await supabase.rpc("get_or_create_direct_conversation", { other: value });
    if (error) return { error: FAILED };
    redirect(`/messages/${data}`);
  }

  const { error } =
    kind === "request"
      ? await supabase.from("friend_requests").insert({ receiver_id: value })
      : kind === "accept"
        ? await supabase.rpc("accept_friend_request", { request_id: value })
        : kind === "cancel"
          ? await supabase.from("friend_requests").delete().eq("id", value)
          : kind === "remove"
            ? await supabase.from("friendships").delete().eq("user_low", pair[0]).eq("user_high", pair[1])
            : kind === "block"
              ? await supabase.from("user_blocks").insert({ blocked_id: value })
              : await supabase.from("user_blocks").delete().eq("blocker_id", user.id).eq("blocked_id", value);

  revalidatePath("/", "layout");
  if (error) return { error: FAILED };
}

/** Demande de contact accompagnée d'un message, visible par la personne invitée. */
export async function sendInvitation(target: string, message: string): Promise<{ error: string } | void> {
  const value = id.parse(target);
  const text = z.string().trim().min(1).max(300).safeParse(message);
  if (!text.success) return { error: "Écrivez un message (300 caractères maximum)." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("friend_requests").insert({ receiver_id: value, message: text.data });
  if (error?.code === "PGRST204") return { error: "Les invitations avec message ne sont pas encore activées." };
  revalidatePath("/", "layout");
  if (error) return { error: FAILED };
}

export async function reportUser(_: FormState, form: FormData): Promise<FormState> {
  const parsed = reportSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Décrivez le problème (5 à 1000 caractères)." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("reports").insert(parsed.data);
  return error ? { error: FAILED } : { success: "Signalement envoyé." };
}

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { error: error.code === "23505" ? "Ce nom d'utilisateur est déjà pris." : FAILED };
  revalidatePath("/", "layout");
  return { success: "Profil enregistré." };
}

export async function updatePrivacy(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .update({
      show_presence: form.get("show_presence") === "on",
      read_receipts: form.get("read_receipts") === "on",
      notify_messages: form.get("notify_messages") === "on",
    })
    .eq("id", user.id);
  revalidatePath("/", "layout");
  return error ? { error: FAILED } : { success: "Préférences enregistrées." };
}

export async function logout(scope: "local" | "global") {
  const { supabase } = await requireUser();
  await supabase.auth.signOut({ scope: scope === "global" ? "global" : "local" });
  redirect("/login");
}

export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  if (form.get("confirm") !== "SUPPRIMER") return { error: "Saisissez SUPPRIMER pour confirmer." };
  const admin = createAdminClient();
  if (!admin) return { error: "Suppression indisponible : SUPABASE_SERVICE_ROLE_KEY n'est pas configurée sur le serveur." };

  // Fichiers : avatars et pièces jointes des conversations (supprimées pour les deux participants).
  const { data: memberships } = await admin.from("conversation_members").select("conversation_id, conversations(type)").eq("user_id", user.id);
  const folders = [{ bucket: "avatars", prefix: user.id }, { bucket: "post-media", prefix: user.id }, { bucket: "story-media", prefix: user.id }];
  for (const { conversation_id, conversations } of memberships ?? []) {
    // Dans un groupe, seuls mes propres fichiers sont supprimés.
    if ((conversations as unknown as { type: string } | null)?.type === "group") {
      folders.push({ bucket: "message-attachments", prefix: `${conversation_id}/${user.id}` });
      continue;
    }
    const { data: senders } = await admin.storage.from("message-attachments").list(conversation_id);
    for (const sender of senders ?? []) folders.push({ bucket: "message-attachments", prefix: `${conversation_id}/${sender.name}` });
  }
  for (const { bucket, prefix } of folders) {
    for (;;) {
      const { data: files, error } = await admin.storage.from(bucket).list(prefix, { limit: 100 });
      // Ces buckets n'existent pas tant que leur migration n'est pas appliquée.
      if (error && /^(post|story)-media$/.test(bucket) && /not found/i.test(error.message)) break;
      if (error) return { error: "Suppression des fichiers impossible. Réessayez." };
      if (!files?.length) break;
      const removed = await admin.storage.from(bucket).remove(files.map((f) => `${prefix}/${f.name}`));
      if (removed.error || !removed.data?.length) return { error: "Suppression des fichiers impossible. Réessayez." };
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: FAILED };
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
