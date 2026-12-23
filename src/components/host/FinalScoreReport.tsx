"use client";

// Quick result reporting on a Smashy-run bracket. Players send the set's final score; the TO confirms
// or denies it (TOFinalReview below). Saves the TO typing in every result at a local.
import { Fragment, useState, useTransition, type ReactNode } from "react";
import TitlePrefix from "./TitlePrefix";
import Icon from "@/components/ui/Icon";
import { showToast } from "@/components/ui/Toaster";
import { attempt } from "./attempt";
import { useLanded } from "./useLanded";
import { useT } from "@/lib/i18n/client";
import { confirmAgreedResults, reportFinalScore, reviewFinalScore, withdrawFinalScore } from "@/app/host/live-actions";
import type { FinalReport, PlayerSlot } from "@/lib/liveSet";
import { winsNeeded } from "@/lib/striking";

type Names = [string, string];
const describe = (r: FinalReport, names: Names, t: ReturnType<typeof useT>) => t("setroom.final.won", { name: names[r.winner - 1], w: Math.max(...r.score), l: Math.min(...r.score) });

/** A phrase with one {placeholder} filled by a React node (a bold result): pass MARK as its value. */
const MARK = "\u0001";
function withNode(text: string, node: ReactNode) {
  return <>{text.split(/(\u0001)/).map((part, i) => (part === MARK ? <Fragment key={i}>{node}</Fragment> : part))}</>;
}

/** The scores a best-of-N can end on, winner first: Bo3 → 2–0, 2–1. */
function outcomes(bestOf: number): [number, number][] {
  const need = winsNeeded(bestOf);
  return Array.from({ length: need }, (_, l) => [need, l] as [number, number]);
}

export function PlayerFinalReport({ setId, me, names, bestOf, mine, theirs }: { setId: string; me: PlayerSlot; names: Names; bestOf: number; mine?: FinalReport; theirs?: FinalReport }) {
  const scores = outcomes(bestOf);
  const [won, setWon] = useState<boolean | null>(null);
  const [lost, setLost] = useState<number | null>(scores.length === 1 ? 0 : null); // the loser's games
  const [differ, setDiffer] = useState(false); // "Different score?": they reported something else than I saw
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { box, expect } = useLanded(String(!!mine));
  const t = useT();
  const opp = names[me === 1 ? 1 : 0];
  const said = (r: Pick<FinalReport, "winner" | "score">) => t("setroom.final.won", { name: names[r.winner - 1], w: Math.max(...r.score), l: Math.min(...r.score) });
  const run = (fn: () => Promise<{ error?: string }>, yes = false) =>
    start(async () => {
      setError(null);
      expect(yes ? "yes" : "quiet");
      const res = await attempt(fn, t("common.offline"));
      if (res.error) {
        expect(null);
        setError(res.error);
      } else {
        setWon(null);
        setLost(scores.length === 1 ? 0 : null);
        setDiffer(false);
      }
    });

  if (mine) {
    const differs = theirs && (theirs.winner !== mine.winner || theirs.score.join() !== mine.score.join());
    return (
      <section ref={box} tabIndex={-1} className="card flex scroll-mt-20 flex-col gap-2 p-4 outline-none" aria-labelledby="final-report">
        <h2 id="final-report" data-landed className="self-start font-bold"><Icon name="check" /> {t("setroom.final.reported")}</h2>
        <p className="text-sm">{withNode(t("setroom.final.youReported", { result: MARK }), <b>{said(mine)}</b>)}</p>
        {theirs && !differs && <p className="text-sm text-muted">{t("setroom.final.same", { name: opp })}</p>}
        {differs && <p className="text-sm text-danger">{t("setroom.final.differs", { name: opp, result: said(theirs) })}</p>}
        <button type="button" className="btn btn-md btn-outline self-start" disabled={pending} onClick={() => run(() => withdrawFinalScore(setId))}>
          {pending ? t("common.saving") : t("setroom.final.takeBack")}
        </button>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      </section>
    );
  }

  // Who won, then the score, then one button that says the whole result (round 1625). The score used to send itself:
  // one slip of the thumb told the TO the wrong result.
  const winner: PlayerSlot = won ? me : me === 1 ? 2 : 1;
  const result = won !== null && lost !== null ? { winner, score: (winner === 1 ? [scores[0][0], lost] : [lost, scores[0][0]]) as [number, number] } : null;
  const picker = (
    <>
      {/* The names wrap: a long tag used to run over "I won", so tapping that picked the other player. */}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("setroom.final.didYouWin")}>
        <button type="button" className="ev-pick btn btn-lg btn-outline" aria-pressed={won === true} disabled={pending} onClick={() => setWon(true)}>{t("setroom.iWon")}</button>
        <button type="button" className="ev-pick btn btn-lg btn-outline min-w-0 whitespace-normal wrap-anywhere" aria-pressed={won === false} disabled={pending} onClick={() => setWon(false)}>{t("setroom.theyWon", { name: opp })}</button>
      </div>
      {won !== null && scores.length > 1 && (
        <div className="rise flex gap-2" role="group" aria-label={t("setroom.final.score")}>
          {scores.map(([w, l]) => (
            <button
              key={l}
              type="button"
              className="ev-pick btn btn-lg btn-outline flex-1 font-mono"
              aria-pressed={lost === l}
              aria-label={won ? t("setroom.final.iWon", { w, l }) : t("setroom.final.won", { name: opp, w, l })}
              disabled={pending}
              onClick={() => setLost(l)}
            >
              {w}–{l}
            </button>
          ))}
        </div>
      )}
      {result && (
        <button type="button" className="rise btn btn-lg btn-primary whitespace-normal wrap-anywhere" disabled={pending} onClick={() => run(() => reportFinalScore(setId, result.winner, result.score), true)}>
          {pending ? t("common.saving") : t("setroom.final.send", { result: won ? t("setroom.final.iWon", { w: scores[0][0], l: lost! }) : said(result) })}
        </button>
      )}
    </>
  );

  return (
    <div ref={box} tabIndex={-1} className="scroll-mt-20 outline-none">
      <details className="card p-4" open={!!theirs}>
        <summary className="cursor-pointer py-1 font-bold">{t("setroom.final.summary")}</summary>
        <div className="mt-2 flex flex-col gap-3">
          {theirs && <p className="text-sm">{withNode(t("setroom.final.theyReported", { name: opp, result: MARK }), <b>{said(theirs)}</b>)}</p>}
          <p className="text-meta text-muted">{t("setroom.final.checked")}</p>
          {theirs && !differ && won === null ? (
            // They reported first: agreeing is one tap. Not when I'm already picking: their report arriving then would
            // put this button under my thumb.
            <>
              <button type="button" className="btn btn-lg btn-primary whitespace-normal wrap-anywhere" disabled={pending} onClick={() => run(() => reportFinalScore(setId, theirs.winner, theirs.score), true)}>
                {pending ? t("common.saving") : t("setroom.final.send", { result: said(theirs) })}
              </button>
              <button type="button" className="btn btn-md btn-outline" disabled={pending} onClick={() => setDiffer(true)}>{t("setroom.final.different")}</button>
            </>
          ) : (
            picker
          )}
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        </div>
      </details>
    </div>
  );
}

/** "Confirm all 4 agreeing results" on the host dashboard. */
export function ConfirmAllAgreed({ eventId, count }: { eventId: string; count: number }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-sm btn-primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await attempt(() => confirmAgreedResults(eventId), t("common.offline"));
            setError(res.error ?? null);
            // This button goes away with the results it confirmed, so the answer is a notice (round 1625).
            if (!res.error) showToast(t("hostbracket.review.confirmed", { n: res.confirmed ?? 0 }));
          })
        }
      >
        {pending ? t("hostbracket.review.confirming") : t("hostbracket.review.confirmAll", { n: count })}
      </button>
      {error && <span className="text-sm text-danger" role="alert">{error}</span>}
    </div>
  );
}

/** One-tap confirm from the host dashboard's "Results to confirm" list (agreeing or single reports). */
export function QuickConfirm({ setId }: { setId: string }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await attempt(() => reviewFinalScore(setId, "confirm"), t("common.offline"));
            setError(res.error ?? null);
            if (!res.error) showToast(t("hostbracket.review.confirmed", { n: 1 }));
          })
        }
      >
        {pending ? t("common.saving") : t("hostbracket.review.confirmOne")}
      </button>
      {error && <p className="w-full text-sm text-danger" role="alert">{error}</p>}
    </>
  );
}

export function TOFinalReview({ setId, names, finals }: { setId: string; names: Names; finals: Partial<Record<"1" | "2", FinalReport>> }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const a = finals["1"], b = finals["2"];
  if (!a && !b) return null;
  const agree = a && b && a.winner === b.winner && a.score.join() === b.score.join();
  const decide = (decision: "confirm" | "deny", from?: PlayerSlot) =>
    // Denying throws away what the players sent and tells them, so it asks first.
    (decision === "confirm" || window.confirm(`${t("hostbracket.review.denyRereport")}?`)) &&
    start(async () => {
      const res = await attempt(() => reviewFinalScore(setId, decision, from), t("common.offline"));
      setError(res.error ?? null);
    });
  const reports = ([[1, a], [2, b]] as [PlayerSlot, FinalReport | undefined][]).filter(([, r]) => r) as [PlayerSlot, FinalReport][];

  return (
    <section className="card ev-call flex flex-col gap-3 p-4" aria-labelledby="to-review">
      <h2 id="to-review" className="font-bold">{t("hostbracket.review.title")}</h2>
      {agree ? (
        <>
          <p className="text-sm">{withNode(t("hostbracket.review.agree", { result: MARK }), <b>{describe(a!, names, t)}</b>)}</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-lg btn-primary flex-1" disabled={pending} onClick={() => decide("confirm")}>{t("hostbracket.review.confirm")}</button>
            <button type="button" className="btn btn-lg btn-outline" disabled={pending} onClick={() => decide("deny")}>{t("hostbracket.review.deny")}</button>
          </div>
        </>
      ) : (
        <>
          {reports.length > 1 && <p className="text-sm text-danger">{t("hostbracket.review.differ")}</p>}
          <ul className="flex flex-col gap-2">
            {reports.map(([slot, r]) => (
              <li key={slot} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">
                  {withNode(t("hostbracket.review.reported", { name: names[slot - 1], result: MARK }), <b>{describe(r, names, t)}</b>)}
                  {reports.length === 1 && <span className="text-muted">{t("hostbracket.review.notReported", { name: names[slot === 1 ? 1 : 0] })}</span>}
                </span>
                <button type="button" className="btn btn-md btn-primary" disabled={pending} onClick={() => decide("confirm", slot)}>
                  {reports.length > 1 ? t("hostbracket.review.confirmThis") : t("hostbracket.review.confirmOne")}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-sm btn-outline self-start" disabled={pending} onClick={() => decide("deny")}>{t("hostbracket.review.denyRereport")}</button>
        </>
      )}
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </section>
  );
}

/** Shows how many results are waiting in the browser tab title ("(2) Weekly #4 · Smashy"), for a TO with the page in a background tab. */
/** TO: the number of results waiting, in the tab title ("(2) Weekly #4 · Smashy"). */
export function PendingInTitle({ count }: { count: number }) {
  return <TitlePrefix prefix={count > 0 ? `(${count})` : null} />;
}
