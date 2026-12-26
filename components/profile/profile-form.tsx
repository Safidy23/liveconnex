"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { updateProfile } from "@/app/(app)/actions";
import { Button, Field, inputClass, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { newId } from "@/lib/id";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_TYPES, checkFile, MAX_AVATAR } from "@/lib/validations";
import type { Profile } from "@/types/database";

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(updateProfile, null);
  const [upload, setUpload] = useState({ busy: false, error: "" });
  const router = useRouter();

  async function changeAvatar(file: File) {
    const problem = await checkFile(file, AVATAR_TYPES, MAX_AVATAR);
    if (problem) return setUpload({ busy: false, error: problem });
    setUpload({ busy: true, error: "" });
    const supabase = createClient();
    const path = `${profile.id}/${newId()}.${file.type.split("/")[1]}`;
    const uploaded = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type });
    const error = uploaded.error ?? (await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile.id)).error;
    if (error) return setUpload({ busy: false, error: "Envoi impossible." });
    if (profile.avatar_path) await supabase.storage.from("avatars").remove([profile.avatar_path]);
    setUpload({ busy: false, error: "" });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <Avatar name={profile.display_name} path={profile.avatar_path} size={80} />
        <label className="text-sm font-medium">
          {upload.busy ? "Envoi…" : "Changer l’avatar (JPEG, PNG, WebP, 2 Mo)"}
          <input
            type="file"
            accept={AVATAR_TYPES.join(",")}
            disabled={upload.busy}
            className="mt-1 block max-w-full text-sm"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void changeAvatar(file);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {upload.error && <Notice kind="error">{upload.error}</Notice>}
      <form action={action} className="space-y-4" key={`${profile.username}|${profile.display_name}|${profile.bio}`}>
        {state?.error && <Notice kind="error">{state.error}</Notice>}
        {state?.success && <Notice>{state.success}</Notice>}
        <Field label="Nom affiché" name="display_name" defaultValue={profile.display_name} maxLength={60} required error={state?.fields?.display_name?.[0]} />
        <Field label="Nom d’utilisateur" name="username" defaultValue={profile.username} maxLength={30} required error={state?.fields?.username?.[0]} />
        <label className="block space-y-1 text-sm font-medium">
          <span>Biographie</span>
          <textarea name="bio" defaultValue={profile.bio} maxLength={300} rows={4} className={inputClass} />
        </label>
        <Button type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</Button>
      </form>
    </div>
  );
}
