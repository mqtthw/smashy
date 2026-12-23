// Link preview images ("Open Graph" cards): what shows up when someone pastes a Smashy link into
// iMessage, Discord, X, Instagram DMs… One shared frame so every preview looks like Smashy; each page
// fills in its own part. The visual overhaul's look (docs/visual-overhaul.md): a dark page, one big plane cut at
// 12 degrees in the color of the site's section, and on that plane the one thing the card is about (a date, a score,
// a fighter, a photo). They are mostly seen about 300 pixels wide, so nothing is smaller than 30.
// Everything shown here must be guest-visible: build them with createGuestClient(), never the
// viewer's own client (see lib/supabase/guest.ts).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { ImageResponse } from "next/og";
import type { GameKey } from "./games";
import type { NavSection } from "./navActive";
import { WORDMARK_RATIO, logoWordmark } from "./iconArt";
import { clip } from "./siteMeta";

export { clip };

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

// The site's colors (globals.css, data-skin="melee"), written out: next/og can't read CSS variables.
const PAGE = "#0b0d20"; // --plane-0
/** The page color, for dark letters and shapes on a light or gold fill. */
export const DARK = PAGE;
export const PLATE = "#1d2142"; // --plane-2
export const INK = "#f5f6ff";
export const MUTED = "#aeb4d6";
/** First place, and the accent of a card without a game. */
export const BRAND = "#ffd447";

/** Each section's color, as in the background of its pages (look/background.css). */
const TINT: Record<NavSection, string> = {
  feed: "#3b3fa8",
  discuss: "#0c7a7e",
  events: "#b43c12",
  play: "#23803f",
  learn: "#1769b0",
  watch: "#a02a76",
  history: "#7039b0",
  other: "#4a5288",
};
/** Quieter words on a section's plane. */
export const ON_TINT = "rgba(255,255,255,0.82)";

/** How far a 12 degree edge moves sideways over `height` pixels. */
export const lean = (height: number) => Math.round(height * Math.tan((12 * Math.PI) / 180));

/** Smashy's own words: the site's title face, slanted capitals. What people wrote stays in the text face, as typed. */
export const DISPLAY = { fontFamily: "Display", fontWeight: 700, fontStyle: "italic", textTransform: "uppercase" } as const;

/** Game colors (globals.css). */
export const GAME_COLOR: Record<GameKey, string> = {
  melee: "#fb923c",
  ultimate: "#7fb2ff",
  pplus: "#b79bff",
  smash64: "#4ade80",
  brawl: "#22d3ee",
  smash4: "#f472b6",
};

// The site's own faces (layout.tsx): Instrument Sans for text, Tomorrow for titles and big numbers.
const bodyMedium = readFile(join(process.cwd(), "assets/fonts/InstrumentSans-Medium.woff"));
const bodyBold = readFile(join(process.cwd(), "assets/fonts/InstrumentSans-Bold.woff"));
const display = readFile(join(process.cwd(), "assets/fonts/Tomorrow-BoldItalic.woff"));
// The flame wordmark at 546 x 144, plenty for the corner of a card; only the site's own card shows it bigger.
const smallWordmark = readFile(join(process.cwd(), "assets/logo/wordmark.png"));
// Symbols Instrument Sans doesn't have (★ ☆ ▲ ✓ ≤ …, common in tags and tournament names). Without them,
// next/og asks Google Fonts for the wrong file (Noto Sans Symbols instead of Symbols 2), gets a 400, and
// draws an empty box (round 1180; 41 "Failed to load dynamic font" errors in two days on top8.png).
// Small subsets, emoji left out so those still come as color emoji; see assets/fonts/README.md.
const symbols = readFile(join(process.cwd(), "assets/fonts/NotoSansSymbols2-Subset.ttf"));
const math = readFile(join(process.cwd(), "assets/fonts/NotoSansMath-Subset.ttf"));
const bodyFonts = async () => [
  { name: "Body", data: await bodyMedium, weight: 500 as const, style: "normal" as const },
  { name: "Body", data: await bodyBold, weight: 700 as const, style: "normal" as const },
  { name: "Display", data: await display, weight: 700 as const, style: "italic" as const },
  { name: "Symbols", data: await symbols, weight: 400 as const, style: "normal" as const },
  { name: "Math", data: await math, weight: 400 as const, style: "normal" as const },
];

/**
 * Roughly how wide a line of the card text is (measured for Geist, close to Instrument Sans), in ems: wide letters (W, M) count for more than narrow ones
 * (i, l), and anything outside Latin (Japanese, emoji…) as a full em. A guess, not a measurement,
 * so `oneLine` still cuts off anything that runs past.
 */
export function textEms(text: string): number {
  let ems = 0;
  for (const ch of text) {
    if ("WM@%".includes(ch)) ems += 0.95;
    else if ("mw".includes(ch)) ems += 0.85;
    else if ("ilj!.,:;'|I ".includes(ch)) ems += 0.3;
    else if (/[A-Z]/.test(ch)) ems += 0.7;
    else if (/[a-z0-9]/.test(ch)) ems += 0.57;
    else if (ch.charCodeAt(0) < 0x2000) ems += 0.65;
    else ems += 1;
  }
  return ems;
}

/** The biggest font size (between min and max) at which `text` fits in `width` pixels on one line. */
export function fitWidth(text: string, width: number, max: number, min: number): number {
  const ems = textEms(text);
  if (ems <= 0) return max;
  return Math.max(min, Math.min(max, Math.floor(width / ems)));
}

/** One line that ends in "…" if it still runs past its box (for text whose width can only be guessed). */
export const oneLine = { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" } as const;

/** The biggest size (between min and max) at which `text` wraps into a box of `width` by `height` pixels, no word broken. */
export function fitBox(text: string, width: number, height: number, max: number, min: number): number {
  const words = text.split(/[ \n\t]+/).filter(Boolean).map((w) => textEms(w) * 1.06); // bold letters are a little wider;
  for (let size = max; size > min; size -= 2) {
    const room = width / size;
    let count = 1;
    let used = 0;
    for (const w of words) {
      const next = used ? used + 0.28 + w : w;
      if (next <= room) used = next;
      else {
        // A word wider than the line (or Japanese, which has no spaces) takes as many lines as it needs.
        if (used) count++;
        count += Math.ceil(w / room) - 1;
        used = w % room || room;
      }
    }
    if (words.every((w) => w <= room || w > 14) && count * size * 1.15 <= height) return size;
  }
  return min;
}

/** Text of up to `lines` lines, ending in "…" if there's still more. */
export const lines = (n: number) => ({ display: "block", lineClamp: n, overflow: "hidden", wordBreak: "break-word" }) as const;

/** The big words of a card, as large as fits `width` by `height`. `display`: Smashy's own words, in the title face. */
export function Title({ text, width, height, max = 88, min = 38, display }: { text: string; width: number; height: number; max?: number; min?: number; display?: boolean }) {
  const shown = (display ? text.toUpperCase() : text).replace(/ (\S{1,4})$/, "\u00a0$1"); // no "14" alone on the last line
  const size = fitBox(shown, width, height, max, min);
  return <div style={{ ...(display ? DISPLAY : { fontWeight: 700 }), ...lines(Math.max(1, Math.floor(height / (size * 1.1)))), width, fontSize: size, lineHeight: display ? 1 : 1.1 }}>{shown}</div>;
}

/** A game's name on its own color. */
export function GameTag({ children, color }: { children: ReactNode; color: string }) {
  return <div style={{ display: "flex", background: color, color: PAGE, borderRadius: 3, padding: "5px 16px", fontSize: 32, fontWeight: 700 }}>{children}</div>;
}

/** The first letter of a name, straight on the plane: someone without a picture. */
export function Letter({ name, size }: { name: string; size: number }) {
  return <div style={{ ...DISPLAY, display: "flex", fontSize: size, lineHeight: 1 }}>{name.trim().charAt(0) || "?"}</div>;
}

/** Where the plane's edge is, halfway down the card, unless a card says otherwise. */
const EDGE_X = 720;

export type StandingRow = { key: string; place: string; first: boolean; name: string; note?: string };

/**
 * A finished event's places, for a card's `subject` (with `edge` the same as the card's): one row each, stepping
 * along the plane's slanted edge, first place on gold.
 */
export function Standings({ rows, edge }: { rows: StandingRow[]; edge: number }) {
  const height = Math.min(92, Math.floor(566 / rows.length));
  const gap = 6;
  const top = (630 - rows.length * height + gap) / 2;
  const size = Math.round(height * 0.56);
  // As wide as the widest place ("1", "3rd", "7位"), so the names line up along the slant.
  const placeWidth = Math.round(18 + Math.max(...rows.map((r) => textEms(r.place))) * size * 0.98 + size * 0.6);
  return (
    <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: -edge, top: 0, width: 1200, height: 630 }}>
      {rows.map((r, i) => {
        const y = top + i * height;
        const left = edge + lean(315 - (y + height / 2)) + 34;
        const noteWidth = r.note ? Math.round(textEms(r.note) * size * 0.7) + 20 : 0;
        return (
          <div key={r.key} style={{ position: "absolute", left, top: y, width: 1200 - left, height: height - gap, display: "flex", alignItems: "center", background: r.first ? BRAND : "rgba(11,13,32,0.34)", color: r.first ? PAGE : INK }}>
            <div style={{ ...DISPLAY, textTransform: "none", display: "flex", flexShrink: 0, width: placeWidth, paddingLeft: 18, fontSize: size * 0.86, whiteSpace: "nowrap" }}>{r.place}</div>
            <div style={{ ...oneLine, flex: 1, minWidth: 0, fontWeight: 700, fontSize: fitWidth(r.name, 1200 - left - placeWidth - noteWidth - 40, size, Math.round(size * 0.76)) }}>{r.name}</div>
            {r.note ? <div style={{ display: "flex", paddingRight: 44, fontSize: size * 0.7, fontWeight: 700 }}>{r.note}</div> : null}
          </div>
        );
      })}
    </div>
  );
}

/** A set's two sides, one over the other, for a `wide` card with its `edge` at 860: names on the page, scores on the plane. */
export function ScoreRows({ rows }: { rows: { prefix?: string | null; name: string; score: string | null; dim: boolean }[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", position: "relative" }}>
      {rows.every((r) => r.score === null) ? <div style={{ ...DISPLAY, position: "absolute", left: 822, top: 80, width: 220, display: "flex", justifyContent: "center", fontSize: 130, lineHeight: 1 }}>VS</div> : null}
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", height: 150, color: r.dim ? MUTED : "#ffffff" }}>
          <div style={{ display: "flex", flexDirection: "column", width: 740, paddingRight: 40 }}>
            {r.prefix ? <div style={{ display: "flex", fontSize: 34, color: MUTED, lineHeight: 1.1 }}>{r.prefix}</div> : null}
            <div style={{ ...oneLine, fontWeight: 700, fontSize: fitWidth(r.name, 690, 104, 44), lineHeight: 1.15 }}>{r.name}</div>
          </div>
          {r.score !== null ? (
            // The lower score stands further left, like the plane's edge.
            <div style={{ ...DISPLAY, display: "flex", justifyContent: "center", width: 220, marginLeft: 82 - i * lean(150), fontSize: fitWidth(r.score, 180, 150, 80), lineHeight: 1, color: r.dim ? "rgba(255,255,255,0.62)" : "#ffffff" }}>{r.score}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

type Frame = {
  /** What the link is, top left, e.g. "Post" or "Melee · Set". */
  label?: string;
  /** The game's color, on the mark beside the label. */
  accent?: string;
  /** The part of the site it belongs to: the plane's color. */
  section: NavSection;
  /** Where the plane's edge is, halfway down (default 720 of 1200). */
  edge?: number;
  /** What stands on the plane, in the middle of it (or `Standings`). */
  subject?: ReactNode;
  /** A picture (data URL) that fills the plane instead. */
  picture?: string | null;
  /** Lets the page's part run over the plane too. */
  wide?: boolean;
  children: ReactNode;
  /** How long the card is kept (default an hour on Vercel's network): see SHORT_CARD (round 634). */
  cacheControl?: string;
};

/** Default: an hour on Vercel's network, a day stale. Fine for cards of things that rarely go away. */
const CARD_CACHE = "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400";
/**
 * For posts and profiles (round 634): five minutes, so a post moderators removed, or a profile that went
 * private, stops showing in new link previews soon. `no-store` for a card drawn because a read failed.
 */
export const SHORT_CARD = "public, max-age=300, s-maxage=300, stale-while-revalidate=600";
export const NO_STORE = "no-store";

/** The dark page with the section's plane on it. With `cutout` the plane is left open, for a picture under it. */
function planes(edge: number, tint: string, cutout: boolean): string {
  const slab = (from: number, to: number, fill: string) => {
    const x = (at: number, y: number) => at + lean(315 - y);
    return `<polygon points="${x(from, 0)},0 ${x(to, 0)},0 ${x(to, 630)},630 ${x(from, 630)},630" fill="${fill}"/>`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">${slab(-200, edge, PAGE)}${cutout ? "" : slab(edge, 1400, tint)}${cutout ? slab(edge - 14, edge, tint) : `<g opacity="0.4">${slab(edge - 34, edge, tint)}</g>`}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const card = { width: "100%", height: "100%", display: "flex", position: "relative", background: PAGE, color: INK, fontFamily: "Body", fontWeight: 500 } as const;
const full = { position: "absolute", left: 0, top: 0, width: 1200, height: 630 } as const;

/** Renders a full 1200×630 preview card: the frame around a page's own part. */
export async function renderOg({ label, accent = BRAND, section, edge = EDGE_X, subject, picture, wide, children, cacheControl = CARD_CACHE }: Frame) {
  const tint = TINT[section];
  const logo = `data:image/png;base64,${(await smallWordmark).toString("base64")}`;
  const pictureX = edge - lean(315);
  // Up to where the edge leaves room at the label's height and at the bottom.
  const textWidth = edge - 64 - 74;
  return new ImageResponse(
    (
      <div style={card}>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img>
          <img src={picture} alt="" width={1200 - pictureX} height={630} style={{ position: "absolute", left: pictureX, top: 0, width: 1200 - pictureX, height: 630, objectFit: "cover" }} />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        <img src={planes(edge, tint, !!picture)} alt="" width={1200} height={630} style={full} />

        {subject ? <div style={{ position: "absolute", left: edge, top: 0, width: 1200 - edge, height: 630, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>{subject}</div> : null}

        <div style={{ ...full, display: "flex", flexDirection: "column", padding: "50px 64px 46px" }}>
          {label ? (
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
              <div style={{ display: "flex", width: 16, height: 38, marginLeft: 5, background: accent, transform: "skewX(-12deg)" }} />
              <div style={{ ...DISPLAY, display: "flex", fontSize: fitWidth(label.toUpperCase(), textWidth, 36, 24), letterSpacing: 1, whiteSpace: "nowrap" }}>{label}</div>
            </div>
          ) : null}
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, width: wide ? 1072 : textWidth }}>{children}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
            <img src={logo} alt="" height={58} width={Math.round(58 * WORDMARK_RATIO)} />
            <div style={{ display: "flex", fontSize: 30, color: MUTED }}>smashy.gg</div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: await bodyFonts(),
      headers: { "Cache-Control": cacheControl },
    },
  );
}

/**
 * The generic card: the home page, and whenever a page's content isn't public (it's the one people see
 * when smashy.gg itself is shared): the wordmark, one line, and the three main games on the plane.
 */
export async function siteCard(cacheControl = CARD_CACHE) {
  const games: [string, string][] = [["Melee", GAME_COLOR.melee], ["Ultimate", GAME_COLOR.ultimate], ["P+", GAME_COLOR.pplus]];
  return new ImageResponse(
    (
      <div style={card}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        <img src={planes(860, TINT.feed, false)} alt="" width={1200} height={630} style={full} />
        <div style={{ ...full, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 64px", gap: 40 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
          <img src={await logoWordmark()} alt="" height={Math.round(700 / WORDMARK_RATIO)} width={700} />
          <div style={{ ...DISPLAY, display: "flex", width: 700, fontSize: 62, lineHeight: 1.1 }}>Everything Smash, in one place</div>
        </div>
        {games.map(([name, color], i) => {
          const y = 315 + (i - 1) * 104;
          return (
            <div key={name} style={{ position: "absolute", left: 900 + lean(315 - y), top: y - 45, width: 400, height: 90, display: "flex", alignItems: "center", gap: 22, paddingLeft: 24, background: "rgba(11,13,32,0.42)" }}>
              <div style={{ display: "flex", width: 14, height: 44, background: color, transform: "skewX(-12deg)" }} />
              <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>{name}</div>
            </div>
          );
        })}
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: await bodyFonts(),
      headers: { "Cache-Control": cacheControl },
    },
  );
}

/** Hosts we download preview pictures from (Twitch's and YouTube's image servers only). */
const IMAGE_HOSTS = [/(^|\.)jtvnw\.net$/, /(^|\.)twitch\.tv$/, /^i\d?\.ytimg\.com$/];

/** Downloads a picture for a card (e.g. a Twitch thumbnail) as a data URL; null if it fails or is slow. */
export async function fetchImage(url: string | null | undefined, timeoutMs = 3000): Promise<string | null> {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || !IMAGE_HOSTS.some((h) => h.test(u.hostname))) return null;
    const res = await fetch(u, { signal: AbortSignal.timeout(timeoutMs) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png)/.test(type)) return null; // the image drawer can't read webp
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 2_000_000) return null;
    return `data:${type.split(";")[0]};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}
