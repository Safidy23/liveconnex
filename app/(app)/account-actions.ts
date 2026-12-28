"use server";

import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { changeEmailSchema, changePasswordSchema } from "@/lib/validations";
import type { FormState } from "@/types/forms";

// Toute modification sensible exige le mot de passe actuel.
async function verifyPassword(password: string) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.auth.signInWithPassword({ email: user.email!, password });
  return { supabase, user, ok: !error };
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors };
  const { supabase, ok } = await verifyPassword(parsed.data.current);
  if (!ok) return { error: "Mot de passe actuel incorrect." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: error.code === "same_password" ? "Choisissez un mot de passe différent de l'ancien." : "Mot de passe refusé." };
  }
  return { success: "Mot de passe mis à jour." };
}

export async function changeEmail(_: FormState, form: FormData): Promise<FormState> {
  const parsed = changeEmailSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: z.flattenError(parsed.error).fieldErrors };
  const { supabase, user, ok } = await verifyPassword(parsed.data.current);
  if (!ok) return { error: "Mot de passe actuel incorrect." };
  if (parsed.data.email.toLowerCase() === user.email?.toLowerCase()) return { error: "C'est déjà votre adresse." };
  const { error } = await supabase.auth.updateUser(
    { email: parsed.data.email },
    { emailRedirectTo: `${publicEnv.appUrl}/auth/confirm` },
  );
  if (error) {
    console.error("email_change:", error.status, error.code);
    return { error: error.code === "over_email_send_rate_limit" ? "Trop d'e-mails envoyés. Réessayez plus tard." : "Changement impossible pour cette adresse." };
  }
  return { success: "Vérifiez vos e-mails (ancienne et nouvelle adresse) pour confirmer le changement." };
}
