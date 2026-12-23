"use client";
// Small moving parts the Arcade's games share (round 945): confetti for a win, the tries meter, a number that
// counts up, and the clock to the next daily puzzle. The motion itself is in globals.css (".arcade-…") and
// stands still for people who ask for less of it.
import Icon from "@/components/ui/Icon";
import { useEffect, useState, useRef } from "react";
import { clock, untilNextPuzzle } from "@/lib/arcade";
import NewTab from "@/components/ui/NewTab";
import type { TileLook } from "@/lib/cssTile";
import { useT } from "@/lib/i18n/client";

/** How a game scrolls something into view: at once for people who ask for less motion. */
const gently = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/** How a scroll moves: smoothly, or at once for people who ask for less motion (round 1625; scripts ignore the CSS rule). */
export const glide = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

const COLORS = ["#ffd447", "#ff5a4f", "#5ad1ff", "#7dff9a", "#c58bff", "#ffffff"];

/** A burst of falling paper over its (position: relative) parent. Decoration only. */
export function Confetti({ pieces = 36 }: { pieces?: number }) {
  return (
    <span aria-hidden="true" className="arcade-confetti">
      {Array.from({ length: pieces }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 9) * 70}ms`, width: i % 3 === 0 ? 6 : 9 }} />
      ))}
    </span>
  );
}

/** The tries meter: one slanted pip per try, red for a miss, green for the hit, hollow for what's left. */
export function Pips({ results, total }: { results: boolean[]; total: number }) {
  return (
    <span aria-hidden="true" className="arcade-pips min-w-0 max-w-full"> {/* ten fit a 320px phone by narrowing */}
      {Array.from({ length: total }, (_, i) => (
        // A miss is also a low stub (look/arcade.css), so red and green aren't the only difference.
        <span key={i} className={results[i] === undefined ? undefined : results[i] ? "pip-right" : "pip-wrong"} />
      ))}
    </span>
  );
}

/** A number that runs up to its value when shown (an entrant count being revealed). */
export function CountUp({ to, ms = 600 }: { to: number; ms?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setShown(to));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - start) / ms);
      setShown(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [to, ms]);
  return <span className="tabular-nums">{shown.toLocaleString("en-US")}</span>;
}

/** "Next puzzle in 07:04:09", ticking. Empty until the browser has the time. */
export function NextPuzzle({ className = "text-meta text-muted", bare = false }: { className?: string; bare?: boolean }) {
  const t = useT();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(untilNextPuzzle(Date.now()));
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (bare) return <span className={className}>{left === null ? "--:--:--" : clock(left)}</span>;
  return <p className={className}>{left === null ? " " : t("history.arcade.next", { time: clock(left) })}</p>;
}

/**
 * A row of big choice buttons (round 972): an opponent, a stage. Each can have a stock icon. Locked while a round
 * is being played.
 */
/**
 * A row of choices. Characters (every option with a stock icon) show as slots like a character select screen (round
 * 993, Matthew: "edit this character selection to match melee visuals"; stock icons, no game portraits), the pick
 * marked with a coin: `token` "P1" (red) for your character, "CPU" (grey) for the opponent. Round 1046: an option
 * with a `tile` (lib/cssTile.ts) shows Melee's own select-screen tile over its stock icon.
 */
export function Picker<K extends string>({ label, options, value, onPick, locked = false, token }: { label: string; options: { key: K; label: string; icon?: string | null; tile?: TileLook | null }[]; value: K; onPick: (k: K) => void; locked?: boolean; token?: "P1" | "CPU" }) {
  const slots = options.length > 0 && options.every((o) => o.icon);
  // In a row that scrolls sideways, keep the picked one in sight (only the row scrolls, not the page).
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const r = row.current;
    const b = r?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!r || !b || r.scrollWidth <= r.clientWidth) return;
    r.scrollTo({ left: Math.max(0, b.offsetLeft - r.offsetLeft - 16), behavior: gently() });
  }, [value]);
  return (
    <div className="flex min-w-0 flex-col gap-1.5" role="group" aria-label={label}>
      <span className="text-meta font-bold uppercase tracking-wide text-muted">{label}</span>
      {/* On a phone, one row that scrolls sideways (round 980), so the game stays near the top. */}
      <div ref={row} className={`arcade-pick-row flex flex-wrap ${slots ? "gap-1" : "gap-1.5"}`}>
        {slots
          ? options.map((o) => (
              <button key={o.key} type="button" disabled={locked} onClick={() => onPick(o.key)} aria-pressed={value === o.key} data-token={token === "CPU" ? "CPU" : "P1"} className={`arcade-css-slot ${token === "CPU" ? "arcade-css-cpu" : ""}`}>
                <span className="arcade-css-face">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small stock icon */}
                  <img src={o.icon!} alt="" width={24} height={24} />
                  {o.tile && (
                    <span aria-hidden="true" className="arcade-css-tile" style={o.tile.tile}>
                      {o.tile.overlay && <span className="arcade-css-tile-icon" style={o.tile.overlay} />}
                    </span>
                  )}
                </span>
                <span className="arcade-css-name">{o.label}</span>
              </button>
            ))
          : options.map((o) => (
          <button key={o.key} type="button" disabled={locked} onClick={() => onPick(o.key)} aria-pressed={value === o.key} className="arcade-pick">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small stock icon */}
            {o.icon && <img src={o.icon} alt="" width={24} height={24} className="h-6 w-6 object-contain" />}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A character select screen for a long cast (round 1522, Matthew: "Draft up better ui/ux" for Ultimate DI survival's
 * wall of 82 named buttons; he picked the select-screen draft, "build it but use the icons"): the pick large on the
 * left with its name and a Random button, and every fighter as a small stock icon in a grid on the right, the pick
 * with the P1 coin, a search box over it, and the name of the face pointed at under it. The faces come in the order
 * they're given (the game's own select screen order) or A to Z (Matthew: "order the fighters either by series like
 * the ultimate css or alphabetically"). On a phone the grid folds away behind Change, so the game stays near the top.
 */
export function FighterSelect<K extends string>({ label, options, value, onPick, locked = false }: { label: string; options: { key: K; label: string; icon: string | null }[]; value: K; onPick: (k: K) => void; locked?: boolean }) {
  const t = useT();
  const [find, setFind] = useState("");
  const [pointed, setPointed] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [abc, setAbc] = useState(false);
  const picked = options.find((o) => o.key === value) ?? options[0];
  const q = find.trim().toLowerCase();
  const found = q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.key.includes(q)) : options;
  const shown = abc ? [...found].sort((a, b) => a.label.localeCompare(b.label)) : found;
  const choose = (k: K) => {
    onPick(k);
    setOpen(false);
  };
  return (
    <div className="fsel" role="group" aria-label={label} data-open={open || undefined}>
      <div className="fsel-pick">
        <span className="text-meta font-bold uppercase tracking-wide text-muted">{label}</span>
        <span className="fsel-portrait">
          {/* eslint-disable-next-line @next/next/no-img-element -- a stock icon, drawn large */}
          {picked.icon && <img src={picked.icon} alt="" width={64} height={64} />}
        </span>
        <span className="fsel-name">{picked.label}</span>
        <span className="fsel-buttons">
          <button type="button" className="arcade-pick" disabled={locked} onClick={() => choose(options[Math.floor(Math.random() * options.length)].key)}>
            {t("history.arcade.fs.random")}
          </button>
          <button type="button" className="arcade-pick fsel-change" disabled={locked} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t("history.arcade.fs.close") : t("history.arcade.fs.change")}
          </button>
        </span>
      </div>
      <div className="fsel-all">
        <span className="fsel-tools">
          <input type="search" className="fsel-find" value={find} disabled={locked} onChange={(e) => setFind(e.target.value)} placeholder={t("history.arcade.fs.find")} aria-label={t("history.arcade.fs.find")} />
          <span className="fsel-sort" role="group" aria-label={t("history.arcade.fs.sort")}>
            <button type="button" aria-pressed={!abc} onClick={() => setAbc(false)}>{t("history.arcade.fs.gameOrder")}</button>
            <button type="button" aria-pressed={abc} onClick={() => setAbc(true)}>{t("history.arcade.fs.abc")}</button>
          </span>
        </span>
        <div className="fsel-grid" onPointerLeave={() => setPointed(null)}>
          {shown.map((o) => (
            <button key={o.key} type="button" disabled={locked} onClick={() => choose(o.key)} onPointerEnter={() => setPointed(o.label)} onFocus={() => setPointed(o.label)} aria-pressed={value === o.key} aria-label={o.label} title={o.label} className="fsel-face">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small stock icon */}
              {o.icon ? <img src={o.icon} alt="" width={32} height={32} /> : <span>{o.label.slice(0, 2)}</span>}
            </button>
          ))}
        </div>
        <span className="fsel-pointed text-meta text-muted" aria-hidden="true">{pointed ?? "\u00a0"}</span>
      </div>
    </div>
  );
}

/**
 * The tries left as stocks (round 1132, Matthew: "replace the small dots with small stock icons of the character the user
 * is playing as"): the character's stock icon once per try, the lost ones faded and grey, as the game's HUD greys a lost
 * stock. `label` says how many are left, for screen readers.
 */
export function Stocks({ icon, left, total, label }: { icon: string | null; left: number; total: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="inline-flex items-center gap-1">
      {Array.from({ length: total }, (_, i) =>
        icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={icon} alt="" width={20} height={20} className={`h-5 w-5 object-contain transition-[opacity,filter] duration-300 ${i < left ? "" : "opacity-30 grayscale"}`} />
        ) : (
          <span key={i} aria-hidden="true" className={i < left ? "text-brand" : "text-muted opacity-40"}><Icon name="dot" /></span>
        ),
      )}
    </span>
  );
}

/**
 * A block that scrolls itself into view when it appears (round 980: on a phone the result and "Next" under an
 * answer were below the screen). Only as far as needed, clear of the bottom bar.
 */
export function Reveal({ className = "", role, children }: { className?: string; role?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: gently() });
  }, []);
  return (
    <div ref={ref} className={`arcade-reveal ${className}`} role={role}>
      {children}
    </div>
  );
}

/**
 * When a guess box is tapped on a phone, move it to the top of the screen once the keyboard is up (round 981), so the
 * suggestions under it show in the space above the keyboard instead of behind it. `room` is a spacer to put under
 * the suggestions while typing, so the page is long enough to scroll the box that far.
 */
export function useLift() {
  const [typing, setTyping] = useState(false);
  const phone = () => window.matchMedia("(max-width: 639px)").matches;
  const lift = (el: HTMLElement) => el.scrollIntoView({ block: "start", behavior: gently() });
  const onFocus = (e: React.FocusEvent<HTMLElement>) => {
    const el = e.currentTarget;
    if (!phone()) return;
    setTyping(true);
    // iPhone Safari scrolls the box into view itself as the keyboard opens; lift once it has, and again once it settles.
    window.setTimeout(() => lift(el), 300);
    window.setTimeout(() => lift(el), 700);
  };
  // After a wrong guess the box sits lower; if typing finds it below the top third of what's visible, lift it again.
  const onInput = (e: React.FormEvent<HTMLElement>) => {
    const el = e.currentTarget;
    if (!phone()) return;
    const vv = window.visualViewport;
    const top = el.getBoundingClientRect().top - (vv?.offsetTop ?? 0);
    if (top > (vv?.height ?? window.innerHeight) / 3) lift(el);
  };
  // Tapping a suggestion blurs the box first: keep the room until the tap has landed.
  const onBlur = () => window.setTimeout(() => setTyping(false), 250);
  const room = typing ? <div aria-hidden="true" className="h-[60vh] sm:hidden" /> : null;
  return { onFocus, onBlur, onInput, room };
}

/**
 * Answers by key (round 1351): 1, 2, 3, 4 pick the first to fourth answer (and any keys in `also`, such as the arrows).
 * Rendered only while a question is open; the Next button takes the focus once answered, so Enter moves on.
 */
export function AnswerKeys<K extends string>({ keys, pick, also }: { keys: readonly K[]; pick: (key: K) => void; also?: Record<string, K> }) {
  const latest = useRef({ keys, pick, also });
  useEffect(() => {
    latest.current = { keys, pick, also };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
      const now = latest.current;
      const key = now.also?.[e.key] ?? (/^[1-9]$/.test(e.key) ? now.keys[Number(e.key) - 1] : undefined);
      if (key === undefined) return;
      e.preventDefault();
      now.pick(key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}

/** The key that picks an answer, shown small on it (not on a touch screen). */
export function KeyNum({ n }: { n: number | string }) {
  return <span aria-hidden="true" className="keys-only arcade-pad-key">{n}</span>;
}

/**
 * "What you missed" on a game's end card (round 1366, first in the knowledge quizzes, round 1351): each question got
 * wrong, what the answer was, and a link to read more where there is one. Open when it's short.
 */
export type MissedItem = { q: React.ReactNode; lines: React.ReactNode[]; href?: string; link?: React.ReactNode };
export function Missed({ items }: { items: MissedItem[] }) {
  const t = useT();
  if (!items.length) return null;
  return (
    <details className="arcade-start-how" open={items.length <= 3}>
      <summary>{t("history.arcade.fq.missed")}</summary>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {items.map((m, i) => (
          <li key={i}>
            <p className="font-semibold">{m.q}</p>
            {m.lines.map((l, j) => <p key={j} className="text-muted">{l}</p>)}
            {m.href && <a href={m.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand">{m.link}&nbsp;<Icon name="external" /><NewTab /></a>}
          </li>
        ))}
      </ul>
    </details>
  );
}
