import { describe, expect, it } from "vitest";
import { ATTACHMENT_TYPES, checkFile, MAX_ATTACHMENT, resetSchema, signupSchema } from "@/lib/validations";

describe("validations", () => {
  it("normalise le nom d'utilisateur", () => {
    const r = signupSchema.parse({ email: "a@example.com", password: "motdepasse", username: " Alice_1 ", display_name: "Alice" });
    expect(r.username).toBe("alice_1");
  });

  it("refuse des mots de passe différents", () => {
    expect(resetSchema.safeParse({ password: "motdepasse1", confirm: "motdepasse2" }).success).toBe(false);
  });

  it("contrôle type et contenu des fichiers", async () => {
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "a.png", { type: "image/png" });
    const fake = new File(["<script>"], "a.png", { type: "image/png" });
    const svg = new File(["<svg/>"], "a.svg", { type: "image/svg+xml" });
    expect(await checkFile(png, ATTACHMENT_TYPES, MAX_ATTACHMENT)).toBeNull();
    expect(await checkFile(fake, ATTACHMENT_TYPES, MAX_ATTACHMENT)).toContain("contenu");
    expect(await checkFile(svg, ATTACHMENT_TYPES, MAX_ATTACHMENT)).toContain("non autorisé");
  });
});
