"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { bansAllowed, bansFor, pickable, score, strikeOrder, winsNeeded, type GameResult, type Side, type StrikeRules } from "@/lib/striking";
import { stageLayout } from "@/lib/stageLayouts";
import type { GameKey } from "@/lib/games";
import StagePlate from "./StagePlate";
import Scoreboard from "@/components/host/Scoreboard";
import Icon from "@/components/ui/Icon";
import { useT } from "@/lib/i18n/client";
import { hitSpark } from "@/lib/hitSpark";

type Phase = "setup" | "strike" | "report" | "ban" | "pick" | "agree" | "done";
type State = {
  phase: Phase;
  names: [string, string];
  first: Side; // who strikes first in game 1
  struck: string[]; // game 1 strikes
  banned: string[]; // this round's bans
  stage: string | null; // the stage being played
  history: GameResult[];
  agreeFrom: Phase | null; // where "both agree on a stage" was opened from
  starters: string[] | null; // quick striking: the stages the players chose as starters
  long: boolean; // this set is one of the ruleset's longer sets (e.g. best of 5 in Top 8)
};

const START: State = { phase: "setup", names: ["Player 1", "Player 2"], first: 0, struck: [], banned: [], stage: null, history: [], agreeFrom: null, starters: null, long: false };
const EDGES = ["border-brand", "border-player-2"] as const; // the turn line's edge, in that player's color
const COLORS = ["text-brand", "text-player-2"] as const; // player 1 red, player 2 blue: a theme color, so it follows Smashy's Light/Dark switch

/** A phrase with one {placeholder} filled by a React node (a colored name): pass MARK as its value. */
const MARK = "\u0001";
function withNode(text: string, node: ReactNode) {
  return <>{text.split(/(\u0001)/).map((part, i) => (part === MARK ? <Fragment key={i}>{node}</Fragment> : part))}</>;
}

/**
 * Stage striking on one phone, passed between both players: game 1 strikes, then each game's bans
 * and counterpick, with the ruleset's DSR, until someone wins the set. The set in progress is kept in
 * this browser tab (sessionStorage), so a locked phone or a reload doesn't lose the score.
 * `pickStarters` (quick striking): players tick their starters; the other stages are counterpicks.
 * When the ruleset has longer sets, the players say which kind this one is (`longFrom`: where those
 * start, e.g. "Top 8").
 */
export default function StageStriker({
  game,
  rules: baseRules,
  gentlemans = false,
  allStages,
  rulesetName,
  storageKey,
  pickStarters = false,
  longFrom = null,
}: {
  /** Which game's stages these are, for their pictures. */
  game?: GameKey;
  rules: StrikeRules;
  gentlemans?: boolean;
  allStages: string[];
  rulesetName: string;
  storageKey: string;
  pickStarters?: boolean;
  longFrom?: string | null;
}) {
  const t = useT();
  const player = (n: number) => t("setroom.strike.player", { n });
  const [s, setS] = useState<State>(() => ({ ...START, names: [player(1), player(2)] }));
  const [past, setPast] = useState<State[]>([]);
  const key = `smashy-strike:${storageKey}`;
  // Pick up a set in progress after a reload (read after the first render, so server and browser match).
  useEffect(() => {
    let saved: (State & { past?: State[] }) | null = null;
    try {
      saved = JSON.parse(window.sessionStorage.getItem(key) ?? "null") as (State & { past?: State[] }) | null;
    } catch {}
    if (!saved || !saved.phase) return;
    // The steps before it come back too (round 1625), so Undo still works after a locked phone.
    const { past: steps, ...state } = saved;
    void Promise.resolve().then(() => {
      setS({ ...START, ...state });
      if (Array.isArray(steps)) setPast(steps);
    });
  }, [key]);
  useEffect(() => {
    try {
      if (s.phase === "setup" && !s.history.length && !s.starters && !past.length) window.sessionStorage.removeItem(key);
      else window.sessionStorage.setItem(key, JSON.stringify({ ...s, past }));
    } catch {}
  }, [s, past, key]);
  // A new step replaces the stages someone just tapped: bring its first line into view and put the keyboard and
  // screen reader on it. Only after a tap, never when a saved set comes back.
  const root = useRef<HTMLDivElement>(null);
  const turnLine = useRef<HTMLParagraphElement>(null);
  const [taps, setTaps] = useState(0);
  const step = `${s.phase}-${s.history.length}`;
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    if (!taps) return;
    if ((root.current?.getBoundingClientRect().top ?? 0) < 0) root.current?.scrollIntoView({ block: "start" });
    (turnLine.current ?? root.current)?.focus({ preventScroll: true }); // the setup has no turn line
    if (step.startsWith("done")) hitSpark(turnLine.current, { big: true });
  }, [step, taps]);
  const [flips, setFlips] = useState(0); // coin flips so far: the same side twice still shows that it was flipped
  const rules: StrikeRules =
    pickStarters && s.starters ? { ...baseRules, starters: s.starters, counterpicks: allStages.filter((x) => !s.starters!.includes(x)) } : baseRules;
  const go = (next: State) => {
    setTaps((n) => n + 1);
    setPast((p) => [...p.slice(-30), s]);
    setS(next);
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setTaps((n) => n + 1);
    setPast(past.slice(0, -1));
    setS(prev);
  };

  const order = strikeOrder(rules.starters.length, rules.pattern).map((x) => ((x + s.first) % 2) as Side);
  const [w0, w1] = score(s.history);
  const bestOf = s.long && rules.bestOfLong ? rules.bestOfLong : rules.bestOf;
  const bans = bansFor(rules, bestOf);
  const need = winsNeeded(bestOf);
  const last = s.history[s.history.length - 1];
  const winner = last?.winner ?? 0;
  const loser = (1 - winner) as Side;
  const name = (side: Side) => <b className={COLORS[side]}>{s.names[side]}</b>;
  const pool = [...new Set([...rules.starters, ...rules.counterpicks])];

  const tile = (stage: string, opts: { onClick?: () => void; state?: "struck" | "banned" | "blocked" | "picked" | "open" }) => {
    const st = opts.state ?? "open";
    return (
      <li key={stage}>
        {/* The platform layout first: players recognize a stage by its shape faster than by its name. */}
        <button
          type="button"
          // aria-disabled, not disabled: striking a stage must not throw the keyboard off it.
          aria-disabled={!opts.onClick || undefined}
          onClick={opts.onClick}
          data-state={st}
          className={`stage-tile ${opts.onClick ? "" : "cursor-default"}`}
        >
          <StagePlate name={stage} game={game} />
          {(st === "struck" || st === "banned") && (
            <span aria-hidden="true" className="stage-tile-x hit-pop"><Icon name="close" /></span>
          )}
          <span className="stage-tile-name">{stage}</span>
          {st === "struck" && <span className="sr-only">{t("setroom.strike.struck")}</span>}
          {st === "banned" && <span className="stage-tile-note">{t("setroom.strike.banned")}</span>}
          {st === "blocked" && <span className="stage-tile-note">{t("setroom.strike.blocked")}</span>}
        </button>
      </li>
    );
  };

  const header = s.phase !== "setup" && (
    <Scoreboard status={s.phase === "done" ? "final" : "live"} left={{ name: name(0), score: w0 }} right={{ name: name(1), score: w1 }} winner={s.phase === "done" ? (w0 > w1 ? 1 : 2) : null} />
  );

  // Undo sits in the turn line at the top, always in reach: a wrong tap is the likeliest slip with a phone passed
  // around. In the setup it's there after "New set", which otherwise threw the score away.
  const undoButton = <button type="button" onClick={undo} disabled={!past.length} className="btn btn-md btn-outline shrink-0"><Icon name="undo" /> {t("setroom.strike.undo")}</button>;
  /** Whose turn it is and what to do, staying on screen while the stages scroll. */
  const turnBar = (text: ReactNode, side: Side | null) => (
    <div className="glass-sticky sticky top-0 z-[5] -mx-4 flex items-center gap-3 border-b border-line px-4 py-2">
      <p ref={turnLine} tabIndex={-1} role="status" className={`min-w-0 flex-1 border-l-4 pl-3 text-xl leading-snug wrap-anywhere outline-none ${side === null ? "border-line-strong" : EDGES[side]}`}>
        <span key={side ?? "both"} className="rise block">{text}</span>
      </p>
      {undoButton}
    </div>
  );

  const toolbar = s.phase !== "setup" && s.phase !== "done" && (
    <div className="flex flex-wrap gap-2">
      {gentlemans && (s.phase === "strike" || s.phase === "pick" || s.phase === "ban") && (
        <button type="button" onClick={() => go({ ...s, phase: "agree", agreeFrom: s.phase })} className="btn btn-md btn-ghost">{t("setroom.strike.agree")}</button>
      )}
      <button type="button" onClick={() => go({ ...START, names: s.names, starters: s.starters, long: s.long })} className="btn btn-md btn-ghost ml-auto">{t("setroom.strike.newSet")}</button>
    </div>
  );

  let body: React.ReactNode = null;
  if (s.phase === "setup") {
    body = (
      <div className="flex flex-col gap-4">
        {past.length > 0 && <div>{undoButton}</div>}
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((i) => (
            <label key={i} className="flex flex-col gap-1 text-sm">
              <span className={`font-semibold ${COLORS[i]}`}>{player(i + 1)}</span>
              <input
                value={s.names[i]}
                maxLength={30}
                onFocus={(e) => e.currentTarget.select()} // typing replaces "Player 1"
                autoComplete="off"
                onChange={(e) => setS({ ...s, names: (i === 0 ? [e.target.value, s.names[1]] : [s.names[0], e.target.value]) as [string, string] })}
                className="field"
              />
            </label>
          ))}
        </div>
        {pickStarters && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">{t("setroom.strike.starters")} <span className="font-normal text-muted">{t("setroom.strike.startersHint")}</span></legend>
            <div className="flex flex-wrap gap-2">
              {allStages.map((st) => {
                const on = rules.starters.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setS({ ...s, starters: on ? rules.starters.filter((x) => x !== st) : allStages.filter((x) => x === st || rules.starters.includes(x)) })}
                    className="chip"
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        {rules.bestOfLong && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">{t("setroom.strike.howLong")}</legend>
            <div className="flex flex-wrap gap-2">
              {[false, true].map((long) => (
                <label key={String(long)} className="chip">
                  <input type="radio" name="length" checked={s.long === long} onChange={() => setS({ ...s, long })} className="sr-only" />
                  {t("setroom.bestOf", { n: (long ? rules.bestOfLong : rules.bestOf) ?? rules.bestOf })}
                  {long && longFrom ? ` (${longFrom})` : ""}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">{t("setroom.strike.whoFirst")} <span className="font-normal text-muted">{t("setroom.strike.whoFirstHint")}</span></legend>
          <div className="flex flex-wrap gap-2">
            {([0, 1] as Side[]).map((i) => (
              <label key={`${i}-${flips}`} className={`chip max-w-full whitespace-normal wrap-anywhere ${flips > 0 && s.first === i ? "hit-pop" : ""}`}>
                <input type="radio" name="first" checked={s.first === i} onChange={() => setS({ ...s, first: i })} className="sr-only" />
                {s.names[i] || player(i + 1)}
              </label>
            ))}
            <button type="button" onClick={() => { setS({ ...s, first: (Math.random() < 0.5 ? 0 : 1) as Side }); setFlips(flips + 1); }} className="btn btn-sm btn-ghost">{t("setroom.strike.flip")}</button>
            <span role="status" className="sr-only">{flips > 0 && <span key={flips}>{s.names[s.first] || player(s.first + 1)}</span>}</span>
          </div>
        </fieldset>
        <button
          type="button"
          disabled={rules.starters.length === 0}
          onClick={() => go({ ...s, names: [s.names[0].trim() || player(1), s.names[1].trim() || player(2)], phase: rules.starters.length > 1 ? "strike" : "report", stage: rules.starters.length === 1 ? rules.starters[0] : null })}
          className="btn btn-lg btn-primary"
        >
          {t("setroom.strike.start")}
        </button>
        <p className="text-meta text-muted">
          {t("setroom.strike.summary", {
            ruleset: rulesetName,
            bestOf,
            starters: t("setroom.strike.starterCount", { n: rules.starters.length }),
            counterpicks: rules.counterpicks.length ? t("setroom.strike.counterpickCount", { n: rules.counterpicks.length }) : "",
            order: order.map((x) => (x === s.first ? "A" : "B")).join("-") || t("setroom.strike.none"),
            bans: bans === 0 ? t("setroom.strike.noBans") : t("setroom.strike.banCount", { n: bans }),
            dsr: rules.dsr !== "none" ? t("setroom.strike.dsr", { dsr: rules.dsr }) : "",
          })}
        </p>
      </div>
    );
  } else if (s.phase === "strike") {
    const turn = order[s.struck.length];
    const left = order.slice(s.struck.length).findIndex((x) => x !== turn);
    const strikesNow = left === -1 ? order.length - s.struck.length : left;
    body = (
      <>
        {turnBar(withNode(t("setroom.strike", { name: MARK, n: strikesNow }), name(turn)), turn)}
        <ul className="stage-tiles">
          {rules.starters.map((st) =>
            tile(st, {
              state: s.struck.includes(st) ? "struck" : "open",
              onClick: s.struck.includes(st)
                ? undefined
                : () => {
                    const struck = [...s.struck, st];
                    if (struck.length >= order.length) {
                      const stage = rules.starters.find((x) => !struck.includes(x)) ?? null;
                      go({ ...s, struck, stage, phase: "report" });
                    } else go({ ...s, struck });
                  },
            }),
          )}
        </ul>
      </>
    );
  } else if (s.phase === "report" || s.phase === "agree") {
    if (s.phase === "agree") {
      body = (
        <>
          {turnBar(t("setroom.strike.agreeAny"), null)}
          <ul className="stage-tiles">{allStages.map((st) => tile(st, { onClick: () => go({ ...s, stage: st, banned: [], phase: "report", agreeFrom: null }) }))}</ul>
          <button type="button" onClick={() => (past.length ? undo() : setS({ ...s, phase: s.agreeFrom ?? "report", agreeFrom: null }))} className="btn btn-md btn-ghost self-start">{t("common.back")}</button>
        </>
      );
    } else {
      body = (
        <>
          {turnBar(<><b>{t("setroom.game", { n: s.history.length + 1 })}</b> · <span className="sr-only">{s.stage}. </span>{t("setroom.strike.whoWon")}</>, null)}
          <div className="rise stage-picked">
            {s.stage && <StagePlate name={s.stage} game={game} />}
            <div className="stage-picked-words">
              <p className="stage-picked-name">{s.stage}</p>
              {s.stage && stageLayout(s.stage)?.note && <p className="text-meta">{stageLayout(s.stage)!.note}</p>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([0, 1] as Side[]).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => {
                  const history = [...s.history, { stage: s.stage!, winner: side }];
                  const [a, b] = score(history);
                  if (a >= need || b >= need) return go({ ...s, history, phase: "done" });
                  const nextLoser = (1 - side) as Side;
                  go({ ...s, history, banned: [], stage: null, phase: bansAllowed(rules, history, nextLoser, bestOf) > 0 ? "ban" : "pick" });
                }}
                className="btn btn-lg btn-outline h-auto min-h-16 min-w-0 whitespace-normal"
              >
                <span className={`min-w-0 wrap-anywhere ${COLORS[side]}`}>{s.names[side]}</span>
              </button>
            ))}
          </div>
        </>
      );
    }
  } else if (s.phase === "ban") {
    const allowed = bansAllowed(rules, s.history, loser, bestOf);
    body = (
      <>
        {turnBar(withNode(t("setroom.ban", { name: MARK, game: s.history.length, n: allowed - s.banned.length }), name(winner)), winner)}
        <ul className="stage-tiles">
          {pool.map((st) =>
            tile(st, {
              state: s.banned.includes(st) ? "banned" : "open",
              onClick: s.banned.includes(st)
                ? undefined
                : () => {
                    const banned = [...s.banned, st];
                    go({ ...s, banned, phase: banned.length >= allowed ? "pick" : "ban" });
                  },
            }),
          )}
        </ul>
      </>
    );
  } else if (s.phase === "pick") {
    const open = pickable(rules, s.history, s.banned, loser);
    body = (
      <>
        {turnBar(withNode(t("setroom.pick", { name: MARK, game: s.history.length + 1 }), name(loser)), loser)}
        <ul className="stage-tiles">
          {pool.map((st) =>
            tile(st, {
              state: s.banned.includes(st) ? "banned" : open.includes(st) ? "open" : "blocked",
              onClick: open.includes(st) ? () => go({ ...s, stage: st, phase: "report" }) : undefined,
            }),
          )}
        </ul>
        {rules.dsr !== "none" && <p className="text-meta text-muted">{rules.dsr === "standard" ? t("setroom.strike.dsrStandard") : t("setroom.strike.dsrModified")}</p>}
      </>
    );
  } else if (s.phase === "done") {
    const champ: Side = w0 > w1 ? 0 : 1;
    body = (
      <div className="card card-cut flex flex-col items-center gap-3 p-6 text-center">
        <p ref={turnLine} tabIndex={-1} className="cheer text-2xl font-bold wrap-anywhere outline-none"><Icon name="trophy" /> {withNode(t("setroom.wins", { name: MARK, a: Math.max(w0, w1), b: Math.min(w0, w1) }), name(champ))}</p>
        <ol className="text-sm text-muted">
          {s.history.map((g, i) => <li key={i}>{t("setroom.strike.gameResult", { n: i + 1, stage: g.stage, name: s.names[g.winner] })}</li>)}
        </ol>
        <button type="button" onClick={() => go({ ...START, names: s.names, starters: s.starters, long: s.long })} className="btn btn-lg btn-primary">{t("setroom.strike.newSet")}</button>
        {undoButton}
      </div>
    );
  }

  return (
    <div ref={root} tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {header}
      {body}
      {toolbar}
    </div>
  );
}
