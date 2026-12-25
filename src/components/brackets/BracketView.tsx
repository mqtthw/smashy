"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import ZoomPan from "./ZoomPan";
import AutoRefresh from "./AutoRefresh";
import Icon from "@/components/ui/Icon";
import { useStoredState } from "@/lib/useStoredState";
import { scoreText } from "@/lib/brackets/score";
import { refreshWindow } from "@/lib/brackets/refreshWindow";
import { upsetFactor } from "@/lib/brackets/upset";
import { bracketPath, setPath, type Bracket, type BracketRound, type BracketSet, type BracketSource, type SetPlayer } from "@/lib/brackets/types";
import { useT } from "@/lib/i18n/client";
import { localRound } from "@/lib/i18n/rounds";
import { findPlayerInEvent } from "@/app/brackets/actions";
import { projectBracket, type Projection } from "@/lib/brackets/projected";
import { bracketLinks, treeOrder } from "@/lib/brackets/links";
import TreeLines from "./TreeLines";
import PathRow from "./PathRow";
import { FIND_PLAYER } from "./FindPlayerButton";
import { onePlayer, playerPath, type PathStep } from "@/lib/brackets/path";

type Tr = ReturnType<typeof useT>;

// Linkable sets have a real id (start.gg numbers, parry.gg UUIDs); unstarted start.gg previews don't.
const linkable = (id: string) => /^\d+$/.test(id) || /^[0-9a-f-]{36}$/i.test(id);

/** What a screen reader says for a set's box (lib/brackets/setLabel.ts, in the visitor's language). */
function setAria(s: BracketSet, t: Tr): string {
  const [a, b] = s.players;
  const name = (p: SetPlayer | null, i: 0 | 1) => p?.name ?? (s.waitingOn[i] ? localRound(s.waitingOn[i]!, t) : t("hostbracket.view.ariaTbd"));
  const round = localRound(s.roundLabel, t);
  const where = s.identifier ? t("hostbracket.view.ariaWhere", { round, id: s.identifier }) : round;
  let state = s.state === "live" ? t("hostbracket.view.ariaLive") : t("hostbracket.view.ariaNotPlayed");
  if (s.state === "done" && a && b) {
    const [winner, loser] = a.won ? [a, b] : [b, a];
    const score = [scoreText(winner.score, loser.score), scoreText(loser.score, winner.score)];
    state =
      loser.score === -1
        ? t("hostbracket.view.ariaWonDq", { name: winner.name })
        : score[0] && score[1]
          ? t("hostbracket.view.ariaWonScore", { name: winner.name, w: score[0], l: score[1] })
          : t("hostbracket.view.ariaWon", { name: winner.name });
  }
  return t("hostbracket.view.aria", { where, a: name(a, 0), b: name(b, 1), state });
}

function PlayerRow({ p, waiting, done, highlight, otherScore = null, projected = null }: { p: SetPlayer | null; waiting: string | null; done: boolean; highlight: boolean; otherScore?: number | null; projected?: SetPlayer | null }) {
  const t = useT();
  if (!p && projected) {
    // The projected bracket: who the seeds say gets here (greyed and slanted, so it never reads as real).
    return (
      <div className={`set-row items-center pr-2.5 italic text-muted ${highlight ? "bg-brand/10" : ""}`} title={t("hostbracket.view.projectedHint")}>
        <span className="flex min-w-0 items-baseline gap-1.5">
          {projected.seed !== null && <span className="w-5 shrink-0 text-right text-[0.6875rem] tabular-nums not-italic">{projected.seed}</span>}
          <span className="truncate">{projected.name}</span>
        </span>
        <span className="shrink-0 text-[10px] uppercase tracking-wide not-italic">{t("hostbracket.view.projectedTag")}</span>
      </div>
    );
  }
  if (!p) {
    return (
      <div className="set-row items-center pr-2.5 text-meta italic text-muted">
        <span className="truncate">{waiting ? localRound(waiting, t) : t("event.tbd")}</span>
      </div>
    );
  }
  const lost = done && !p.won;
  return (
    <div className={`set-row ${highlight ? "bg-brand/10" : ""}`}>
      <span className={`flex min-w-0 items-center gap-1.5 ${lost ? "text-muted" : ""}`}>
        {p.seed !== null && <span className="w-5 shrink-0 text-right text-[0.6875rem] tabular-nums text-muted">{p.seed}</span>}
        <span className={`truncate ${p.won ? "font-bold" : ""}`}>
          {p.prefix && <span className="font-normal text-muted">{p.prefix} </span>}
          {p.name}
        </span>
      </span>
      {/* Scoreboard-style: the scores fill the ends of the rows, and once it's over the winner's is a light
          plate. Only where there is a score to show (some start.gg sets record a winner without one). */}
      {p.score !== null && (
        <span className={`set-score ${!done ? "set-score-live" : p.won ? "set-score-won" : ""}`}>{scoreText(p.score, otherScore)}</span>
      )}
    </div>
  );
}

export function SetCard({ s, source, query, dim = false, found = false, proj = null }: { s: BracketSet; source: BracketSource; query: string; dim?: boolean; found?: boolean; proj?: Projection | null }) {
  const t = useT();
  const hit = (p: SetPlayer | null) => !!query && !!p && `${p.prefix ?? ""} ${p.name}`.toLowerCase().includes(query);
  const shown = s.state === "pending" ? proj?.get(s.id) ?? null : null;
  // A lower seed beat a higher one (not by DQ): how many placement groups apart they were seeded.
  const [a, b] = s.players;
  const winner = a?.won ? a : b?.won ? b : null;
  const loser = winner === a ? b : a;
  const upset = s.state === "done" && winner && loser && a?.score !== -1 && b?.score !== -1 ? upsetFactor(winner.seed, loser.seed) : 0;
  const body = (
    <div
      data-hit={found ? "" : undefined}
      data-open={found && s.state !== "done" ? "" : undefined}
      data-live={s.state === "live" ? "" : undefined}
      className={`set-box text-body ${dim ? "opacity-30" : ""}`}
    >
      <div className="set-head">
        <span>{s.identifier ? t("hostbracket.view.set", { id: s.identifier }) : localRound(s.roundLabel, t)}</span>
        {s.reported ? <span className="font-semibold text-brand" title={t("hostbracket.view.reportedHint")}><Icon name="clipboard" /> {t("hostbracket.view.reported")}</span> : s.state === "live" ? <span className="font-bold text-white"><Icon name="dot" /> {t("hostbracket.view.live")}</span> : s.state === "done" ? (upset > 0 ? <span className="font-semibold text-foreground" title={t("hostbracket.view.upsetHint", { winner: winner!.seed ?? "", loser: loser!.seed ?? "" })}>{t("hostbracket.view.upset", { n: upset })}</span> : <span>{t("hostbracket.view.final")}</span>) : s.setup ? <span className="font-semibold text-foreground"><Icon name="pin" /> {s.setup}</span> : null}
      </div>
      <PlayerRow p={s.players[0]} waiting={s.waitingOn[0]} done={s.state === "done"} highlight={hit(s.players[0]) || hit(shown?.[0] ?? null)} otherScore={s.players[1]?.score} projected={shown?.[0] ?? null} />
      <PlayerRow p={s.players[1]} waiting={s.waitingOn[1]} done={s.state === "done"} highlight={hit(s.players[1]) || hit(shown?.[1] ?? null)} otherScore={s.players[0]?.score} projected={shown?.[1] ?? null} />
    </div>
  );
  return linkable(s.id) && (s.players[0] || s.players[1]) ? (
    <Link href={setPath(source, s.id)} className="block w-full" aria-label={setAria(s, t)}>
      {body}
    </Link>
  ) : (
    body
  );
}

function matches(s: BracketSet, query: string, proj: Projection | null = null) {
  if (!query) return true;
  const shown = s.state === "pending" ? proj?.get(s.id) : undefined;
  return [...s.players, ...(shown ?? [])].some((p) => p && `${p.prefix ?? ""} ${p.name}`.toLowerCase().includes(query));
}

function RoundsList({ rounds, source, query, proj = null, focus = null }: { rounds: BracketRound[]; source: BracketSource; query: string; proj?: Projection | null; focus?: string | null }) {
  const t = useT();
  const shown = rounds.map((r) => ({ ...r, sets: r.sets.filter((s) => matches(s, query, proj)) })).filter((r) => r.sets.length);
  if (!shown.length) return <p className="p-6 text-center text-muted">{query ? t("hostbracket.view.noneWithPlayer") : t("hostbracket.view.noSets")}</p>;
  return (
    <div className="flex flex-col">
      {!query && (
        <nav aria-label={t("hostbracket.view.jump")} className="flex gap-2 overflow-x-auto border-b border-line px-4 py-2 print:hidden">
          {shown.map((r) => (
            <a key={r.key} href={`#round-${r.key}`} className="chip shrink-0 py-1 text-meta">{localRound(r.label, t)}</a>
          ))}
        </nav>
      )}
      {shown.map((r) => (
        <section key={r.key} id={`round-${r.key}`} className="flex scroll-mt-(--bracket-bar,7rem) flex-col gap-2 border-b border-line px-4 pb-3">
          {/* The round stays named under the search bar while its sets scroll by (round 1625). */}
          <div className="sticky top-(--bracket-bar,3.5rem) z-[4] -mx-4 glass-sticky px-4 pb-1.5 pt-3 print:static">
            <h3 className="bk-round">{localRound(r.label, t)}</h3>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {r.sets.map((s) => <div key={s.id} data-set={s.id}><SetCard s={s} source={source} query={query} found={focus === s.id} proj={proj} /></div>)}
          </div>
        </section>
      ))}
    </div>
  );
}

function Tree({ rounds: listed, source, query, top8, proj = null }: { rounds: BracketRound[]; source: BracketSource; query: string; top8: string | null; proj?: Projection | null }) {
  const t = useT();
  // The lines between sets (round 1570), with each round's sets put level with the sets that feed them;
  // a looked-for player's own path stands out.
  const links = useMemo(() => bracketLinks(listed), [listed]);
  const rounds = useMemo(() => treeOrder(listed, links), [listed, links]);
  const hot = useMemo(() => (query ? new Set(rounds.flatMap((r) => r.sets.filter((s) => matches(s, query, proj)).map((s) => s.id))) : null), [rounds, query, proj]);
  if (!rounds.length) return null;
  return (
    <section>
      <div>
        <div className="relative flex min-w-max items-stretch gap-6">
          <TreeLines links={links} hot={hot} />
          {rounds.map((r) => (
            <div key={r.key} className="flex w-56 flex-col" data-top8={r.key === top8 ? "" : undefined}>
              <p className="bk-round mb-3 truncate">{localRound(r.label, t)}</p>
              <div className="flex flex-1 flex-col justify-around gap-3">
                {r.sets.map((s) => (
                  <div key={s.id} data-set={s.id}>
                    <SetCard s={s} source={source} query={query} dim={!!query && !matches(s, query, proj)} found={!!query && matches(s, query, proj)} proj={proj} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * A live bracket's "Live now" and "Up next": the sets being played, then the ones ready to start (both
 * players known), earliest rounds first. So someone watching doesn't have to hunt through the tree.
 */
function LiveStrip({ rounds, source }: { rounds: BracketRound[]; source: BracketSource }) {
  const t = useT();
  const all = rounds.flatMap((r) => r.sets);
  const live = all.filter((s) => s.state === "live");
  const next = all
    .filter((s) => s.state === "pending" && s.players[0] && s.players[1])
    .sort((a, b) => Math.abs(a.round) - Math.abs(b.round) || Number(b.winnersSide) - Number(a.winnersSide))
    .slice(0, 6);
  // A live update can make this strip taller, shorter or empty while someone reads further down: keep what they're
  // reading where it is. Most browsers do this themselves; iPhone Safari doesn't (round 1625).
  const box = useRef<HTMLDivElement>(null);
  const tall = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const before = tall.current;
    const now = el.offsetHeight;
    tall.current = now;
    if (before === null || before === now || CSS.supports("overflow-anchor", "auto")) return;
    if (el.getBoundingClientRect().top + before <= 0) window.scrollBy({ top: now - before, behavior: "instant" });
  });
  const row = (title: string, sets: BracketSet[]) =>
    sets.length > 0 && (
      <div className="flex flex-col gap-1.5">
        <h3 className="flex items-center gap-1.5 px-4 text-meta font-semibold uppercase tracking-wide text-muted">{title} <span className="font-normal normal-case">· {sets.length}</span></h3>
        <div className="flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:thin]">
          {sets.map((s) => (
            <div key={s.id} className="w-60 shrink-0">
              <SetCard s={s} source={source} query="" />
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <div ref={box}>
      {(live.length > 0 || next.length > 0) && (
        <section aria-label={t("hostbracket.view.liveStrip")} className="flex flex-col gap-3 border-b border-line py-3 print:hidden">
          {row(t("hostbracket.view.liveNow"), live)}
          {row(t("hostbracket.view.upNext"), next)}
        </section>
      )}
    </div>
  );
}

/**
 * "Find a player" found nobody in this pool (round 456): ask start.gg which pool of the event they're
 * in, and offer it (Zain was in Top 132 Pool I1 while the page showed Pool H1).
 */
function ElsewhereInEvent({ bracket, query }: { bracket: Bracket; query: string }) {
  const t = useT();
  // hits null: it couldn't be looked up, which isn't the same as nobody found.
  const [found, setFound] = useState<{ q: string; hits: { tag: string; groupId: string }[] | null } | null>(null);
  const [asks, setAsks] = useState(0);
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      findPlayerInEvent(bracket.event.eventId, query)
        .then((hits) => !stale && setFound({ q: query, hits }))
        .catch(() => !stale && setFound({ q: query, hits: null }));
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [bracket.event.eventId, query, asks]);
  const label = (id: string) => bracket.event.groups.find((g) => g.id === id)?.label ?? null;
  if (found?.q !== query) return <p className="px-4 pt-3 text-meta text-muted">{t("hostbracket.view.lookingElsewhere")}</p>;
  if (!found.hits) {
    return (
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
        <span role="status" className="text-meta text-muted">{t("browse.bracket.elsewhereFailed")}</span>
        <button
          type="button"
          onClick={() => {
            setFound(null);
            setAsks((n) => n + 1);
          }}
          className="btn btn-sm btn-outline"
        >
          {t("browse.tryAgain")}
        </button>
      </div>
    );
  }
  const hits = found.hits.filter((h) => h.groupId !== bracket.groupId && label(h.groupId));
  if (!hits.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
      <span className="text-meta text-muted">{t("hostbracket.view.elsewhere")}</span>
      {hits.map((h) => (
        <Link key={h.groupId + h.tag} href={`${bracketPath(bracket.event.source, bracket.event.eventId, h.groupId)}&q=${encodeURIComponent(h.tag)}`} className="btn btn-sm btn-outline">
          {t("hostbracket.view.elsewhereIn", { tag: h.tag, pool: label(h.groupId)! })}
        </Link>
      ))}
    </div>
  );
}

export default function BracketView({
  bracket,
  initialQuery = "",
  myName = null,
  myHref = null,
  top8Href = null,
  movesOn = false,
}: {
  bracket: Bracket;
  initialQuery?: string;
  myName?: string | null;
  myHref?: string | null; // their sets are in another pool: "My sets" goes there
  top8Href?: string | null; // Top 8 is played in another pool: "Top 8" goes there
  movesOn?: boolean; // this pool is finished, and the link opens the event's next phase once that starts
}) {
  const t = useT();
  const [view, setView] = useStoredState("smashy-bracket-view", "rounds");
  // The projected bracket (round 452): off until someone turns it on; remembered on this device.
  const [projectedPref, setProjectedPref] = useStoredState("smashy-bracket-projected", "off");
  const canProject = !bracket.finished && bracket.type !== "round_robin" && bracket.type !== "swiss";
  const projectedOn = canProject && projectedPref === "on";
  const proj = useMemo(() => (projectedOn ? projectBracket(bracket) : null), [projectedOn, bracket]);
  const [raw, setRaw] = useState(initialQuery);
  const query = raw.trim().toLowerCase();
  const source = bracket.event.source;
  const elimination = bracket.type === "double" || bracket.type === "single";
  const winners = useMemo(() => bracket.rounds.filter((r) => r.winnersSide), [bracket.rounds]);
  const losers = useMemo(() => bracket.rounds.filter((r) => !r.winnersSide), [bracket.rounds]);
  // Where Top 8 starts: Winners Semis (and the last 4 losers rounds) in double elimination,
  // the quarter-finals in single elimination. Grand Finals rounds don't count.
  const top8 = useMemo(() => {
    const main = winners.filter((r) => !/grand/i.test(r.label));
    return losers.length
      ? { winners: main.at(-2)?.key ?? null, losers: losers.at(-4)?.key ?? losers[0]?.key ?? null }
      : { winners: main.at(-3)?.key ?? main[0]?.key ?? null, losers: null };
  }, [winners, losers]);
  // 8 players or fewer: the whole bracket is Top 8, so there's nothing to jump to.
  const smallBracket = winners.filter((r) => !/grand/i.test(r.label)).length <= 3;
  const treeRef = useRef<HTMLDivElement>(null);
  const jump = (to: "start" | "top8") => {
    const el = treeRef.current;
    if (!el) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let left = 0;
    let top = 0;
    const cols = to === "top8" ? [...el.querySelectorAll<HTMLElement>("[data-top8]")] : [];
    if (cols.length) {
      // Line up the left edge with whichever Top 8 column starts first (winners or losers),
      // and show the winners side's Top 8 from its first set.
      const base = el.getBoundingClientRect();
      left = Math.min(...cols.map((c) => c.getBoundingClientRect().left - base.left + el.scrollLeft)) - 16;
      const firstSet = cols[0].querySelector("a, .set-box");
      if (firstSet) top = firstSet.getBoundingClientRect().top - base.top + el.scrollTop - 48;
    }
    el.scrollTo({ left: Math.max(0, left), top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
  };
  const tree = elimination && view === "tree";

  // The tree shows one side at a time (round 1572): Winners or Losers. Looking for a player opens the
  // side their set that matters is on (their first unfinished set; if they're done, their latest one),
  // until the visitor picks a side themselves.
  const [picked, setPicked] = useState<{ side: "winners" | "losers"; q: string } | null>(null);
  // Round 1607 (Matthew: on a Top 8 the tabs are "unnecessary hiding"): only a big bracket shows one
  // side at a time. Round 1608 (Matthew: "top 64 should show"): big means over 64 players in it. A
  // smaller one shows both, Winners above Losers, and the two buttons just move the view to that side.
  const players = useMemo(() => new Set(bracket.rounds.flatMap((r) => r.sets.flatMap((x) => x.players.flatMap((p) => (p ? [p.entrantId] : []))))).size, [bracket.rounds]);
  const split = losers.length > 0 && players > 64;
  const toSide = (x: "winners" | "losers") => {
    // Moves both the page and the tree's own box, whichever needs it (scroll-mt clears the sticky search bar).
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    treeRef.current?.querySelector<HTMLElement>(`[data-side="${x}"]`)?.scrollIntoView({ block: "start", inline: "start", behavior: smooth ? "smooth" : "auto" });
  };
  const sideHits = useMemo(() => {
    const count = (rounds: BracketRound[]) => (query ? rounds.reduce((n, r) => n + r.sets.filter((x) => matches(x, query, proj)).length, 0) : 0);
    return { winners: count(winners), losers: count(losers) };
  }, [winners, losers, query, proj]);
  const foundSide = useMemo(() => {
    if (!query || !losers.length) return null;
    const found = bracket.rounds.flatMap((r) => r.sets).filter((x) => matches(x, query, proj));
    const open = found.find((x) => x.state !== "done");
    const latest = found.every((x) => x.completedAt) ? [...found].sort((a, b) => a.completedAt! - b.completedAt!).at(-1) : found.at(-1);
    const set = open ?? latest;
    return set ? (set.winnersSide ? "winners" : "losers") : null;
  }, [bracket.rounds, losers.length, query, proj]);
  const side = !losers.length ? "winners" : picked && picked.q === query ? picked.side : (foundSide ?? picked?.side ?? "winners");
  // The search landed on one player: their whole path in a row above the tree, across both sides
  // (round 1605). Tapping a set there opens its side and brings it into view.
  const who = useMemo(() => (elimination && query ? onePlayer(bracket.rounds, query) : null), [elimination, bracket.rounds, query]);
  const path = useMemo(() => (who ? playerPath(bracket.rounds, who) : []), [bracket.rounds, who]);
  const [focusOn, setFocusOn] = useState<{ id: string; q: string } | null>(null);
  const focus = focusOn && focusOn.q === query ? focusOn.id : null;
  const pickStep = (step: PathStep) => {
    setPicked({ side: /grand/i.test(step.set.roundLabel) || step.set.winnersSide ? "winners" : "losers", q: query });
    setFocusOn({ id: step.set.id, q: query });
    // The list of rounds has every set on one page: bring that one to the middle.
    if (!tree) document.querySelector(`[data-set="${CSS.escape(step.set.id)}"]`)?.scrollIntoView({ block: "center" });
  };
  // A name tapped elsewhere on the page (the Top 8 box, round 1606) fills the search; the search box
  // comes into view so the path row under it is on screen.
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onFind = (e: Event) => {
      const name = (e as CustomEvent<string>).detail;
      if (typeof name !== "string" || !name) return;
      setRaw(name);
      searchRef.current?.scrollIntoView({ block: "start" });
    };
    window.addEventListener(FIND_PLAYER, onFind);
    return () => window.removeEventListener(FIND_PLAYER, onFind);
  }, []);

  // Arriving from another pool's "Top 8" button (#top8): show the tree at Top 8.
  const arrivedTop8 = useRef(false);
  useEffect(() => {
    if (arrivedTop8.current || window.location.hash !== "#top8" || !elimination) return;
    if (view !== "tree") return setView("tree");
    arrivedTop8.current = true;
    requestAnimationFrame(() => requestAnimationFrame(() => jump("top8")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Searching in the tree: other sets fade, so bring the first match into view.
  const hits = query ? bracket.rounds.reduce((n, r) => n + r.sets.filter((x) => matches(x, query, proj)).length, 0) : 0;
  const noneHere = query.length >= 2 && !bracket.rounds.some((r) => r.sets.some((x) => matches(x, query, proj)));
  // Done once per search, side and picked set: coming back from a set's page runs this again, and used to throw the
  // tree back to round 1 (round 1625).
  const placed = useRef<string | null>(null);
  useEffect(() => {
    const spot = tree ? [query, side, focus].join("\n") : null;
    if (placed.current === spot) return;
    placed.current = spot;
    if (!tree) return;
    const el = treeRef.current;
    // The set that matters now: their first unfinished set; if they're done, their last one.
    const all = el ? [...el.querySelectorAll<HTMLElement>("[data-hit]")] : [];
    const wanted = focus && el ? el.querySelector<HTMLElement>(`[data-set="${CSS.escape(focus)}"]`) : null;
    const first = wanted ?? all.find((x) => x.hasAttribute("data-open")) ?? all.at(-1);
    if (!el) return;
    if (!first) {
      el.scrollTo({ left: 0, top: 0, behavior: "auto" }); // (not returned: newer browsers hand back a promise)
      return;
    }
    const base = el.getBoundingClientRect();
    const r = first.getBoundingClientRect();
    el.scrollTo({ left: Math.max(0, r.left - base.left + el.scrollLeft - 16), top: Math.max(0, r.top - base.top + el.scrollTop - 48), behavior: "auto" });
  }, [tree, query, side, focus]);

  // Full screen (round 1573): the tree and its buttons take the whole window, over the site's own
  // menus. Esc or the button leaves; the page behind doesn't scroll meanwhile.
  const [fullOn, setFullOn] = useState(false);
  const full = fullOn && tree;
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      const at = document.activeElement;
      // Esc in a filled search box clears it first.
      if (e.key === "Escape") return at === searchRef.current && searchRef.current?.value ? undefined : setFullOn(false);
      if (e.key !== "Tab" || !rootRef.current) return;
      // Tab stays in here: the page behind is covered, so its links would take the focus out of sight.
      const stops = [...rootRef.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, [tabindex="0"]')].filter((x) => x.offsetWidth > 0);
      const edge = e.shiftKey ? stops[0] : stops.at(-1);
      if (at !== edge && rootRef.current.contains(at)) return;
      e.preventDefault();
      (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
    };
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  // The search bar wraps to two or three lines on a phone: its real height places what sticks or lands under it. In the
  // iPhone app the bar itself sticks below the phone's clock (globals.css), so that strip counts too.
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const watch = new ResizeObserver(() => rootRef.current?.style.setProperty("--bracket-bar", `calc(${bar.offsetHeight}px + env(safe-area-inset-top, 0px))`));
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);

  // Printing: the tree is wider than a sheet of paper, so the printed bracket is always the list
  // of rounds (it's swapped in just for the print, then back).
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  return (
    <div ref={rootRef} className={full && !printing ? "fixed inset-0 z-[70] flex flex-col bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-foreground" : undefined}>
      {/* Only for brackets read from another site (start.gg, parry.gg): we can't hear their changes. One hosted
          on Smashy has live updates (BracketLive) and reloads only when something changed. */}
      {(!bracket.finished || movesOn) && source !== "smashy" && <AutoRefresh seconds={movesOn ? 60 : 30} {...refreshWindow(bracket)} />}
      <div ref={barRef} className="sticky top-0 z-[5] flex flex-wrap items-center gap-2 border-b border-line glass-sticky px-4 py-2 print:hidden">
        <label htmlFor="bracket-search" className="sr-only">{t("hostbracket.view.find")}</label>
        <input
          id="bracket-search"
          ref={searchRef}
          type="search"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          // "Search" on a phone's keyboard puts the keyboard away, so what was found is on screen.
          onKeyDown={(e) => e.key === "Enter" && window.matchMedia("(pointer: coarse)").matches && e.currentTarget.blur()}
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={t("hostbracket.view.find")}
          className="field min-w-0 grow basis-full py-1.5 sm:basis-0"
        />
        {myName && myHref ? (
          <Link href={`${myHref}${myHref.includes("?") ? "&" : "?"}q=${encodeURIComponent(myName)}`} className="chip py-1 text-meta">
            <Icon name="user" /> {t("entering.mysets.title")}
          </Link>
        ) : myName && (
          <button
            type="button"
            aria-pressed={raw === myName}
            onClick={() => setRaw(raw === myName ? "" : myName)}
            className="chip py-1 text-meta"
          >
            <Icon name="user" /> {t("entering.mysets.title")}
          </button>
        )}
        {elimination && (
          <div role="group" aria-label={t("hostbracket.view.layout")} className="flex gap-1">
            <button type="button" aria-pressed={view !== "tree"} onClick={() => { setView("rounds"); setFullOn(false); }} className="chip py-1 text-meta">{t("hostbracket.view.rounds")}</button>
            <button type="button" aria-pressed={view === "tree"} onClick={() => setView("tree")} className="chip py-1 text-meta">{t("hostbracket.view.tree")}</button>
          </div>
        )}
        {canProject && (
          <button
            type="button"
            aria-pressed={projectedOn}
            onClick={() => setProjectedPref(projectedOn ? "off" : "on")}
            className="chip py-1 text-meta"
            title={t("hostbracket.view.projectedHint")}
          >
            <Icon name="chart" /> {t("hostbracket.view.projected")}
          </button>
        )}
        <button type="button" onClick={() => window.print()} className="chip py-1 text-meta" title={t("hostbracket.view.printHint")}>
          <Icon name="printer" /> {t("hostbracket.view.print")}
        </button>
      </div>
      {/* What the search found, said aloud: the sets change below without the focus moving. */}
      <p role="status" className="sr-only">{query.length < 2 ? "" : hits ? t("hostbracket.view.found", { n: hits }) : t("hostbracket.view.noneWithPlayer")}</p>
      {!bracket.finished && !query && !full && <LiveStrip rounds={bracket.rounds} source={source} />}
      {noneHere && source === "startgg" && bracket.event.groups.length > 1 && <ElsewhereInEvent bracket={bracket} query={raw.trim()} />}
      {tree && !printing ? (
        <>
          <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
            {losers.length > 0 && (
              <div role="group" aria-label={t("hostbracket.view.side")} className="flex gap-1">
                {(["winners", "losers"] as const).map((x) => (
                  <button key={x} type="button" aria-pressed={split ? side === x : undefined} onClick={() => (split ? setPicked({ side: x, q: query }) : toSide(x))} className="chip py-1 text-meta">
                    {t(`hostbracket.view.${x}`)}
                    {query && sideHits[x] > 0 && <span className="font-normal"> · {sideHits[x]}</span>}
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={() => jump("start")} className="btn btn-sm btn-outline"><Icon name="arrowLeft" /> {t("hostbracket.view.toRound1")}</button>
            {!top8Href && smallBracket ? null : top8Href ? (
              <Link href={`${top8Href}#top8`} className="btn btn-sm btn-outline">{t("hostbracket.view.toTop8")}</Link>
            ) : (
              <button type="button" onClick={() => jump("top8")} className="btn btn-sm btn-outline">{t("hostbracket.view.toTop8")}</button>
            )}
            {query ? (
              <span aria-hidden="true" className="text-meta text-muted">{hits ? t("hostbracket.view.found", { n: hits }) : t("hostbracket.view.noneInPool")}</span>
            ) : (
              // Only where there's room for it: beside the buttons in full screen on a large screen.
              full && <span className="text-meta text-muted max-lg:hidden">{t("hostbracket.view.dragTip")}</span>
            )}
            <button type="button" aria-pressed={full} onClick={() => setFullOn(!full)} className="chip ml-auto py-1 text-meta">
              {full ? t("hostbracket.view.exitFull") : t("hostbracket.view.fullScreen")}
            </button>
          </div>
          {path.length > 0 && <PathRow bracket={bracket} steps={path} name={path[0].me.name} focus={focus} onPick={pickStep} />}
          <ZoomPan ref={treeRef} label={t("hostbracket.view.treeLabel")} fill={full} className={full ? "border-t border-line" : "max-h-[75vh] border-y border-line"}>
            <div className="flex w-max flex-col gap-6 p-4">
              {!split && losers.length > 0 ? (
                <>
                  <div data-side="winners" className="scroll-mt-16">
                    <h3 className="bk-side">{t("hostbracket.view.winners")}</h3>
                    <Tree rounds={winners} source={source} query={query} top8={top8.winners} proj={proj} />
                  </div>
                  <div data-side="losers" className="scroll-mt-16 border-t border-line pt-4">
                    <h3 className="bk-side">{t("hostbracket.view.losers")}</h3>
                    <Tree rounds={losers} source={source} query={query} top8={top8.losers} proj={proj} />
                  </div>
                </>
              ) : side === "winners" ? (
                <Tree rounds={winners} source={source} query={query} top8={top8.winners} proj={proj} />
              ) : (
                <Tree rounds={losers} source={source} query={query} top8={top8.losers} proj={proj} />
              )}
            </div>
          </ZoomPan>
        </>
      ) : (
        <>
          {path.length > 0 && !printing && <PathRow bracket={bracket} steps={path} name={path[0].me.name} focus={focus} onPick={pickStep} />}
          <RoundsList rounds={bracket.rounds} source={source} query={printing ? "" : query} proj={printing ? null : proj} focus={printing ? null : focus} />
        </>
      )}
    </div>
  );
}
