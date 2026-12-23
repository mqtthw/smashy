// Two sides and the score between them (a set, or how often each has won): the side ahead gets the light plate.
// `bar`: also draw each side's share of the total under it. Works on the server and in the browser. Styles: look/stats.css.
type Score = string | number;

export default function Versus({ left, right, a, b, lead, bar = false, large = false }: { left: React.ReactNode; right: React.ReactNode; a: Score; b: Score; lead: "a" | "b" | null; bar?: boolean; large?: boolean }) {
  const total = Number(a) + Number(b);
  const plate = (side: "a" | "b", score: Score) => (
    <span className="duel-plate" data-lead={lead === side ? "" : undefined}>
      <span>{score}</span>
    </span>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className={`duel ${large ? "duel-lg" : ""}`}>
        <div className="duel-side">{left}</div>
        <div className="duel-score">
          {plate("a", a)}
          <span className="sr-only">–</span>
          {plate("b", b)}
        </div>
        <div className="duel-side">{right}</div>
      </div>
      {bar && total > 0 && (
        <div className="split" aria-hidden="true">
          <span data-lead={lead === "a" ? "" : undefined} style={{ flexGrow: Number(a) }} />
          <span data-lead={lead === "b" ? "" : undefined} style={{ flexGrow: Number(b) }} />
        </div>
      )}
    </div>
  );
}

export const leadOf = (a: number, b: number) => (a > b ? "a" : b > a ? "b" : null);
