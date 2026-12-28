import Link from "next/link";

const PARTS = /(https?:\/\/[^\s]+|@[aàÀ] la une|@[a-z0-9_]{3,30})/i;

/** Texte avec liens cliquables et mentions (« @pseudo », « @à la une »). */
export function RichText({ text }: { text: string }) {
  // Les morceaux d'indice impair sont ceux capturés.
  const parts = text.split(PARTS);
  return parts.map((part, i) => {
    if (!(i % 2)) return part;
    if (part.startsWith("http")) return <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="relative z-10 break-all underline">{part}</a>;
    // Une arobase collée à un mot est une adresse e-mail, pas une mention.
    if (/[a-z0-9_.@]$/i.test(parts[i - 1])) return part;
    if (part.includes(" ")) return <strong key={i} className="text-brand">{part}</strong>;
    return <Link key={i} href={`/u/${part.slice(1).toLowerCase()}`} className="relative z-10 font-semibold text-brand">{part}</Link>;
  });
}
