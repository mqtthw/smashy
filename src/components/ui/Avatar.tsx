const SIZES = {
  sm: "h-8 w-8 text-sm",
  md: "h-10 w-10 text-base",
  lg: "h-16 w-16 text-2xl",
} as const;

// Letter avatars get one of these tints, picked from the name, so people are easier to tell apart.
// A light letter on a dark tint of the same color.
const TINTS = [
  "bg-red-500/25 text-red-300",
  "bg-orange-500/25 text-orange-300",
  "bg-amber-500/25 text-amber-300",
  "bg-lime-500/25 text-lime-300",
  "bg-emerald-500/25 text-emerald-300",
  "bg-cyan-500/25 text-cyan-300",
  "bg-blue-500/25 text-blue-300",
  "bg-violet-500/25 text-violet-300",
  "bg-fuchsia-500/25 text-fuchsia-300",
];

/** The first character of a name as people see it (a whole emoji or accented letter, not half of one). */
export function firstGrapheme(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  const Seg = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  const first = Seg ? new Seg("en", { granularity: "grapheme" }).segment(trimmed)[Symbol.iterator]().next().value?.segment : Array.from(trimmed)[0];
  return (first ?? "?").toUpperCase();
}

export function tintFor(name: string): string {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return TINTS[h % TINTS.length];
}

/** Square profile picture with small corners, like a slot on a select screen: their uploaded picture, or the first letter of their tag on a color picked from it. */
export default function Avatar({ name, src, size = "md", className = "" }: { name: string; src?: string | null; size?: keyof typeof SIZES; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" aria-hidden="true" loading="lazy" className={`shrink-0 rounded-[4px] bg-surface-2 object-cover ${SIZES[size]} ${className}`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 select-none items-center justify-center rounded-[4px] font-display font-bold ${tintFor(name)} ${SIZES[size]} ${className}`}
    >
      {firstGrapheme(name)}
    </span>
  );
}
