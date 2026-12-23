// A placement as a small leaning plate: gold, silver and bronze for 1st to 3rd, a quiet one below that. Used where
// results list places (a bracket's Top 8, a player's top 8s at majors) instead of medal emoji. The look is in
// app/look/icons.css. Safe on the server.

/** `label` is the place in words for screen readers ("1st"); the plate itself shows just the number. */
export default function PlaceMark({ place, label, size = "md" }: { place: number; label?: string; size?: "sm" | "md" }) {
  return (
    <span
      className={`place-mark ${size === "sm" ? "place-mark-sm" : ""}`}
      data-place={place}
      aria-label={label}
      role={label ? "img" : undefined}
      aria-hidden={label ? undefined : true}
    >
      {place}
    </span>
  );
}

/** Gold, silver and bronze counts as small metal plates with numbers (a series' medal table). */
export function MedalCounts({ gold, silver, bronze }: { gold: number; silver: number; bronze: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 tabular-nums">
      {[gold, silver, bronze].map((n, i) =>
        n > 0 ? (
          <span key={i} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="medal-mark" data-place={i + 1} />
            {n}
          </span>
        ) : null,
      )}
    </span>
  );
}
