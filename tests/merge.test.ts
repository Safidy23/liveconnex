import { describe, expect, it } from "vitest";
import { mergeMessages, type LocalMessage } from "@/components/chat/merge";

const msg = (id: string, at: string, extra: Partial<LocalMessage> = {}) => ({ id, created_at: at, ...extra }) as LocalMessage;

describe("mergeMessages", () => {
  it("trie et dédoublonne", () => {
    const out = mergeMessages([msg("b", "2026-01-02T00:00:00Z")], [msg("a", "2026-01-01T00:00:00Z"), msg("b", "2026-01-02T00:00:00Z")]);
    expect(out.map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("n'écrase pas un message confirmé par un échec local", () => {
    const out = mergeMessages([msg("a", "2026-01-01T00:00:00Z")], [msg("a", "2026-01-01T00:00:00Z", { state: "failed" })]);
    expect(out[0].state).toBeUndefined();
  });
});
