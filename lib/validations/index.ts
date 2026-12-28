import { z } from "zod";

const email = z.email("Adresse e-mail invalide").max(254);
const password = z.string().min(8, "8 caractères minimum").max(72, "72 caractères maximum");
export const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/, "3 à 30 caractères : lettres, chiffres ou _");
const displayName = z.string().trim().min(1, "Obligatoire").max(60, "60 caractères maximum");

export const loginSchema = z.object({ email, password: z.string().min(1, "Obligatoire").max(72) });
export const signupSchema = z.object({ email, password, username, display_name: displayName });
export const forgotSchema = z.object({ email });
export const resetSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Les mots de passe diffèrent", path: ["confirm"] });
const current = z.string().min(1, "Obligatoire").max(72);
export const changePasswordSchema = z
  .object({ current, password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Les mots de passe diffèrent", path: ["confirm"] });
export const changeEmailSchema = z.object({ email, current });
export const profileSchema = z.object({
  username,
  display_name: displayName,
  bio: z.string().trim().max(300, "300 caractères maximum"),
});
export const reportSchema = z.object({
  target_user_id: z.uuid(),
  reason: z.string().trim().min(5, "5 caractères minimum").max(1000),
});
export const messageSchema = z.string().trim().max(4000, "4000 caractères maximum");

export const MAX_ATTACHMENT = 10 * 1024 * 1024;
export const MAX_AVATAR = 2 * 1024 * 1024;
export const ATTACHMENT_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm",
  "audio/mpeg", "audio/mp4", "audio/ogg",
  "application/pdf", "text/plain", "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Vérifie que les premiers octets correspondent au type annoncé (contrôle côté client). */
export function matchesSignature(type: string, bytes: Uint8Array): boolean {
  const at = (offset: number, ...sig: number[]) => sig.every((b, i) => bytes[offset + i] === b);
  switch (type) {
    case "image/jpeg": return at(0, 0xff, 0xd8, 0xff);
    case "image/png": return at(0, 0x89, 0x50, 0x4e, 0x47);
    case "image/gif": return at(0, 0x47, 0x49, 0x46, 0x38);
    case "image/webp": return at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50);
    case "audio/mpeg": return at(0, 0x49, 0x44, 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    case "audio/ogg": return at(0, 0x4f, 0x67, 0x67, 0x53);
    case "audio/mp4":
    case "video/mp4": return at(4, 0x66, 0x74, 0x79, 0x70);
    case "video/webm": return at(0, 0x1a, 0x45, 0xdf, 0xa3);
    case "application/pdf": return at(0, 0x25, 0x50, 0x44, 0x46);
    case "text/plain": return !bytes.includes(0);
    default: return at(0, 0x50, 0x4b); // zip, docx, xlsx
  }
}

export async function checkFile(file: File, types: string[], max: number): Promise<string | null> {
  if (!types.includes(file.type)) return "Type de fichier non autorisé.";
  if (file.size === 0 || file.size > max) return `Taille maximale : ${max / 1024 / 1024} Mo.`;
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  return matchesSignature(file.type, head) ? null : "Le contenu du fichier ne correspond pas à son type.";
}
