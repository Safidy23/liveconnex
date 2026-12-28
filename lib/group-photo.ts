import { newId } from "@/lib/id";
import { squareImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { MAX_AVATAR } from "@/lib/validations";

/** Recadre, envoie et enregistre la photo d'un groupe. Lève une erreur en cas d'échec. */
export async function uploadGroupPhoto(groupId: string, file: File) {
  const image = await squareImage(file);
  if (image.size > MAX_AVATAR) throw new Error("size");
  const supabase = createClient();
  const path = `${groupId}/${newId()}.${image.type.split("/")[1]}`;
  const uploaded = await supabase.storage.from("avatars").upload(path, image, { contentType: image.type });
  if (uploaded.error) throw uploaded.error;
  const { error } = await supabase.rpc("set_group_photo", { conversation: groupId, path });
  if (error) {
    await supabase.storage.from("avatars").remove([path]);
    throw error;
  }
}
