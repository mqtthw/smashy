"use client";
// Pick'em set by set (docs/pickem-sets-plan.md): the final bracket's sets, open ones first. Tap a player to pick them
// (changeable until the set starts); sets underway show how everyone picked; finished ones say if you were right.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useState } from "react";
import { saveSetPick } from "@/app/pickem/actions";
import { useT } from "@/lib/i18n/client";
import { localRound } from "@/lib/i18n/rounds";
import type { BracketSet, SetStatus } from "@/lib/pickemSets";

type Props = {
  eventId: string;
  sets: BracketSet[];
  /** This member's picks: set id → entrant id. */
  mine: Record<string, string>;
  /** How everyone picked, for sets that have locked: set id → [first, second]. */
  crowd: Record<string, [number, number]>;
  signedIn: boolean;
};

const ORDER: SetStatus[] = ["open", "locked", "done"];

export default function SetPicks({ eventId, sets, mine: saved, crowd, signedIn }: Props) {
  const t = useT();
  const [mine, setMine] = useState(saved);
  // Sets being saved, and the last one picked. Each set saves by itself: a tap on the next one while the first was still
  // going used to be ignored (round 1625).
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [last, setLast] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const pick = async (set: BracketSet, entrantId: string) => {
    if (!signedIn || set.status !== "open" || busy.has(set.id) || mine[set.id] === entrantId) return;
    const before = mine[set.id];
    const undo = () =>
      setMine((m) => {
        const next = { ...m };
        if (before) next[set.id] = before;
        else delete next[set.id];
        return next;
      });
    setMine((m) => ({ ...m, [set.id]: entrantId }));
    setLast(set.id);
    setBusy((b) => new Set(b).add(set.id));
    setErrors((e) => {
      const next = { ...e };
      delete next[set.id];
      return next;
    });
    try {
      const res = await saveSetPick(eventId, set.id, entrantId);
      if (res.error) {
        setErrors((e) => ({ ...e, [set.id]: res.error! }));
        undo();
      }
    } catch {
      setErrors((e) => ({ ...e, [set.id]: t("common.offline") }));
      undo(); // not saved, so not shown as picked
    } finally {
      setBusy((b) => {
        const next = new Set(b);
        next.delete(set.id);
        return next;
      });
    }
  };

  const shown = sets.filter((s) => s.status !== "waiting");
  if (!shown.length) return <p className="card p-4 text-sm text-muted">{t("play.pickem.sets.none")}</p>;
  const groups = ORDER.map((status) => ({ status, list: shown.filter((s) => s.status === status) }));
  const head: Record<SetStatus, string> = { open: t("play.pickem.sets.open"), locked: t("play.pickem.sets.live"), done: t("play.pickem.sets.done"), waiting: "" };

  const card = (s: BracketSet) => {
    const mineHere = mine[s.id];
    const split = crowd[s.id];
    const total = split ? split[0] + split[1] : 0;
    const right = s.status === "done" && mineHere && s.winner ? s.winner === mineHere : null; // a DQ (no winner): neither
    return (
      <li key={s.id} className="card flex flex-col gap-2 p-3">
        <p className="flex items-center justify-between gap-2 text-meta text-muted">
          <span className="truncate font-semibold">{localRound(s.round, t)}</span>
          <span className="shrink-0">
            {right === true && <b className="text-success">{t("play.pickem.sets.right")} · </b>}
            {right === false && <b className="text-danger">{t("play.pickem.sets.wrong")} · </b>}
            {t("play.pickem.sets.worth", { n: s.worth })}
          </span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {s.sides.map((side, i) => {
            if (!side) return <span key={i} />;
            const picked = mineHere === side.entrantId;
            const won = s.status === "done" && s.winner === side.entrantId;
            const score = s.scores[i];
            const share = split && total ? Math.round((split[i] / total) * 100) : null;
            return (
              <button
                key={side.entrantId}
                type="button"
                onClick={() => pick(s, side.entrantId)}
                disabled={!signedIn || s.status !== "open"}
                aria-busy={picked && busy.has(s.id)}
                aria-pressed={picked}
                className="pick-side"
              >
                <span className={`max-w-full truncate font-bold ${won && !picked ? "text-success" : ""}`}>
                  {won && <><Icon name="check" /> </>}
                  {side.tag}
                </span>
                <span className="text-meta text-muted">
                  {side.seed ? t("play.pickem.sets.seed", { n: side.seed }) : ""}
                  {s.status !== "open" && score != null && score >= 0 ? ` · ${score}` : ""}
                  {share !== null ? ` · ${share}%` : ""}
                </span>
                {picked && <span className={`text-meta font-semibold ${last === s.id ? "hit-pop" : ""}`}>{busy.has(s.id) ? t("common.saving") : t("play.pickem.sets.yourPick")}</span>}
              </button>
            );
          })}
        </div>
        {errors[s.id] && <p className="text-meta text-danger" role="alert">{errors[s.id]}</p>}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {!signedIn && (
        <Link prefetch={false} href={`/signin?next=${encodeURIComponent(`/pickem/${eventId}`)}`} className="btn btn-md btn-primary self-start">
          {t("play.pickem.sets.signIn")}
        </Link>
      )}
      {groups.map(({ status, list }) =>
        status === "done" ? (
          list.length > 0 && (
            <details key={status} className="flex flex-col gap-2">
              <summary className="cursor-pointer font-bold">{head.done} ({list.length})</summary>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">{[...list].reverse().map(card)}</ul>
            </details>
          )
        ) : (
          <section key={status} className="flex flex-col gap-2">
            <h3 className="font-bold">
              {head[status]} ({list.length})
            </h3>
            {list.length ? <ul className="grid gap-2 sm:grid-cols-2">{list.map(card)}</ul> : <p className="text-sm text-muted">{t(status === "open" ? "play.pickem.sets.noneOpen" : "play.pickem.sets.noneLive")}</p>}
          </section>
        ),
      )}
    </div>
  );
}
