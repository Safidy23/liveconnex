import type { Message } from "@/types/database";

export type LocalMessage = Message & { state?: "sending" | "failed"; file?: File };

/** Fusion sans doublon, triée par date. Une version confirmée n'est jamais écrasée par une locale. */
export function mergeMessages(list: LocalMessage[], rows: LocalMessage[]): LocalMessage[] {
  const map = new Map(list.map((m) => [m.id, m]));
  for (const row of rows) {
    const current = map.get(row.id);
    if (row.state && current && !current.state) continue;
    map.set(row.id, row);
  }
  return [...map.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}
