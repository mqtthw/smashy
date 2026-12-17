// Link preview images ("Open Graph" cards): what shows up when someone pastes a Smashy link into
// iMessage, Discord, X, Instagram DMs… One shared frame so every preview looks like Smashy; each page
// fills in its own middle part. Since round 1244 (Matthew picked "A: menu screen" of three drawn looks)
// the frame is the site's menu skin: an indigo screen with a grid floor, a red plate naming what the
// link is ("PLAYER", "MELEE · TOP 8"), the wordmark top right, a dark panel with lavender edges, and a
// gold SMASHY.GG bar along the bottom.
// Everything shown here must be guest-visible: build them with createGuestClient(), never the
// viewer's own client (see lib/supabase/guest.ts).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { ImageResponse } from "next/og";
import type { GameKey } from "./games";
import { Wordmark, logoWordmark, wordmarkFont } from "./iconArt";
import { clip } from "./siteMeta";

export { clip };

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

// The menu skin's colours (globals.css, data-skin="melee").
export const INK = "#f4f3ff";
export const MUTED = "#b6b8de";
/** Accents (places 1–3, letters, labels): the skin's gold. */
export const BRAND = "#ffd447";
export const LINE = "rgba(170,180,255,0.3)";
export const SURFACE = "#17154a";
const INDIGO = "#0d0b2a";
const INDIGO_TOP = "#1c1260";
const EDGE = "rgba(190,200,255,0.42)";
const PLATE = "linear-gradient(180deg, #e93a2c, #b8160c)";
const SKY = `radial-gradient(70% 60% at 50% 0%, rgba(124,72,224,0.55), rgba(124,72,224,0) 70%), linear-gradient(180deg, ${INDIGO_TOP} 0%, ${INDIGO} 65%)`;

/** The grid floor at the bottom of the screen, in perspective (next/og has no 3D, so it's an SVG picture). */
const FLOOR = (() => {
  const w = 1200;
  const h = 260;
  let lines = "";
  for (let i = -16; i <= 16; i++) lines += `<line x1="600" y1="0" x2="${600 + i * 130}" y2="${h}"/>`;
  for (let k = 1; k <= 9; k++) {
    const y = (h * Math.pow(k / 9, 2.2)).toFixed(1);
    lines += `<line x1="0" y1="${y}" x2="${w}" y2="${y}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="m"><rect width="${w}" height="${h}" fill="url(#f)"/></mask></defs><g mask="url(#m)" stroke="rgba(150,160,255,0.35)" stroke-width="1.5">${lines}</g></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
})();

/** Heavy slanted capitals, like a menu's screen name (the site's h1–h3): Source Sans 3 Black, leaned. */
export const SLANT = { fontFamily: "Wordmark", fontWeight: 900, textTransform: "uppercase", transform: "skewX(-10deg)" } as const;

/** Game colors (the menu skin's, globals.css). */
export const GAME_COLOR: Record<GameKey, string> = {
  melee: "#fb923c",
  ultimate: "#7fb2ff",
  pplus: "#b79bff",
  smash64: "#4ade80",
  brawl: "#22d3ee",
  smash4: "#f472b6",
};

// The site's own text face (round 877; the cards used Geist, a different font from the pages).
const bodyRegular = readFile(join(process.cwd(), "assets/fonts/SourceSans3-Regular.woff"));
const bodyBold = readFile(join(process.cwd(), "assets/fonts/SourceSans3-Bold.woff"));
// Symbols Source Sans 3 doesn't have (★ ☆ ▲ ✓ ≤ …, common in tags and tournament names). Without them,
// next/og asks Google Fonts for the wrong file (Noto Sans Symbols instead of Symbols 2), gets a 400, and
// draws an empty box (round 1180; 41 "Failed to load dynamic font" errors in two days on top8.png).
// Small subsets, emoji left out so those still come as color emoji; see assets/fonts/README.md.
const symbols = readFile(join(process.cwd(), "assets/fonts/NotoSansSymbols2-Subset.ttf"));
const math = readFile(join(process.cwd(), "assets/fonts/NotoSansMath-Subset.ttf"));
const bodyFonts = async () => [
  { name: "Body", data: await bodyRegular, weight: 400 as const, style: "normal" as const },
  { name: "Body", data: await bodyBold, weight: 700 as const, style: "normal" as const },
  await wordmarkFont(),
  { name: "Symbols", data: await symbols, weight: 400 as const, style: "normal" as const },
  { name: "Math", data: await math, weight: 400 as const, style: "normal" as const },
];

/**
 * Roughly how wide a line of the card text is (measured for Geist; Source Sans 3 is narrower, so it errs safe), in ems: wide letters (W, M) count for more than narrow ones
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

/** Bigger text for short titles, smaller for long ones. */
export function fitSize(text: string, sizes: [number, number][]): number {
  for (const [maxLen, size] of sizes) if (text.length <= maxLen) return size;
  return sizes[sizes.length - 1][1];
}

/** A small square-cornered label in capitals, e.g. a game name. */
export function Pill({ children, color }: { children: ReactNode; color: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", border: `2px solid ${color}`, color, borderRadius: 2, padding: "5px 18px", fontSize: 26, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>
      {children}
    </div>
  );
}

/** A letter avatar: a gold letter on a dark square with a gold edge. */
export function LetterAvatar({ name, size }: { name: string; size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 4,
        background: SURFACE,
        border: `3px solid ${BRAND}`,
        color: BRAND,
        fontFamily: "Wordmark",
        fontWeight: 900,
        fontSize: size * 0.56,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </div>
  );
}

type Frame = {
  /** Right side of the header, e.g. "Post" or "Melee · Set". */
  label?: string;
  accent?: string;
  /** Picture behind everything (data URL), darkened so text stays readable. */
  background?: string | null;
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

/** The gold bar along the bottom of every card. */
function GoldBar({ text, ticker }: { text: string; ticker?: boolean }) {
  // ticker: the home card's strip, gold letters on dark under a gold line, like the site's rotating bar.
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        width: 1200,
        height: ticker ? 58 : 44,
        display: "flex",
        alignItems: "center",
        justifyContent: ticker ? "center" : "flex-start",
        padding: "0 56px",
        background: ticker ? "rgba(13,11,42,0.88)" : BRAND,
        borderTop: ticker ? `2px solid ${BRAND}` : "none",
        color: ticker ? BRAND : "#1a1200",
        fontFamily: "Wordmark",
        fontWeight: 900,
        fontSize: 24,
        letterSpacing: 3,
      }}
    >
      {text}
    </div>
  );
}

/** Renders a full 1200×630 preview card: the menu-skin frame around a page's own middle part. */
export async function renderOg({ label, accent = BRAND, background, children, cacheControl = CARD_CACHE }: Frame) {
  const plateText = label ? label.toUpperCase() : "";
  // Labels run from "POST" to "ULTIMATE · IN PERSON · SIGN-UPS OPEN": the longer ones get smaller letters.
  const plateSize = fitWidth(plateText, 820 - plateText.length * 3, 42, 22);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", backgroundImage: SKY, color: INK, fontFamily: "Body" }}>
        {background && (
          // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img>
          <img src={background} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, objectFit: "cover" }} />
        )}
        {background && (
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 1200,
              height: 630,
              display: "flex",
              backgroundImage: "linear-gradient(180deg, rgba(13,11,42,0.7) 0%, rgba(13,11,42,0.6) 35%, rgba(13,11,42,0.95) 100%)",
            }}
          />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        {!background && <img src={FLOOR} alt="" width={1200} height={260} style={{ position: "absolute", left: 0, bottom: 0, opacity: 0.6 }} />}

        {/* The header: a red plate saying what the link is, the wordmark on the right. */}
        <div style={{ display: "flex", alignItems: "center", height: 92, paddingRight: 52, background: "rgba(13,11,42,0.72)", borderBottom: `2px solid ${EDGE}` }}>
          {label ? (
            <div style={{ display: "flex", alignItems: "center", height: 92, padding: "0 42px 0 56px", backgroundImage: PLATE, borderRight: `5px solid ${accent}` }}>
              <div style={{ ...SLANT, display: "flex", fontSize: plateSize, color: "#ffffff", letterSpacing: 3, whiteSpace: "nowrap" }}>{plateText}</div>
            </div>
          ) : null}
          <div style={{ display: "flex", flex: 1 }} />
          <Wordmark size={64} src={await logoWordmark()} />
        </div>

        {/* The page's own part, in a dark panel with lavender edges. */}
        <div style={{ display: "flex", flex: 1, padding: "22px 48px 62px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              flex: 1,
              padding: "18px 40px",
              background: "rgba(22,20,68,0.84)",
              border: `2px solid ${EDGE}`,
              borderRadius: 3,
              overflow: "hidden",
            }}
          >
            {children}
          </div>
        </div>

        <GoldBar text="SMASHY.GG" />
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
 * when smashy.gg itself is shared). Since round 1244 the menu screen: the wordmark over the grid floor, one
 * slanted line, the three main games, and a gold strip of what's inside.
 */
export async function siteCard(cacheControl = CARD_CACHE) {
  const games: [string, string][] = [["Melee", GAME_COLOR.melee], ["Ultimate", GAME_COLOR.ultimate], ["P+", GAME_COLOR.pplus]];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", backgroundImage: SKY, color: INK, fontFamily: "Body" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        <img src={FLOOR} alt="" width={1200} height={260} style={{ position: "absolute", left: 0, bottom: 0 }} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flex: 1, gap: 28, paddingBottom: 44 }}>
          <Wordmark size={190} src={await logoWordmark()} />
          <div style={{ ...SLANT, display: "flex", fontSize: 52, color: "#ffffff", letterSpacing: 2 }}>Everything Smash, in one place</div>
          <div style={{ display: "flex", gap: 14 }}>
            {games.map(([name, color]) => (
              <Pill key={name} color={color}>{name}</Pill>
            ))}
          </div>
        </div>
        <GoldBar ticker text="LOCALS  ·  BRACKETS  ·  PLAYERS  ·  GUIDES  ·  SMASHY.GG" />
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
