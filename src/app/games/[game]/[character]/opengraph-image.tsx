// Link preview for a character page (round 1244): the fighter's stock icon, name and game in the frame
// of lib/ogCard.tsx. Before this, character links showed the plain site card. Nothing here changes once made, so the
// card is kept a week on Vercel's network: each character is drawn about once a week at most.
import sharp from "sharp";
import { characterName } from "@/lib/characters";
import { GAMES, isGameKey } from "@/lib/games";
import { stockIconUrl } from "@/lib/mainBadge";
import { DISPLAY, GAME_COLOR, MUTED, OG_SIZE, OG_TYPE, renderOg, siteCard, Title } from "@/lib/ogCard";
import { siteUrl } from "@/lib/siteMeta";

export const alt = "A Smash character on Smashy";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

const WEEK = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800";

/** The stock icon (a small webp in public/stock) as a big, still-crisp PNG data URL; null if there's none. */
async function iconPicture(path: string | null): Promise<string | null> {
  if (!path) return null;
  try {
    // Fetched from the site's own static files (public/ isn't part of the function on Vercel); the image drawer can't read webp.
    const res = await fetch(new URL(path, siteUrl()), { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const png = await sharp(Buffer.from(await res.arrayBuffer())).resize(320, 320, { kernel: "nearest", fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ game: string; character: string }> }) {
  const { game, character } = await params;
  const name = isGameKey(game) ? characterName(game, character) : null;
  if (!isGameKey(game) || !name) return siteCard();
  const iconPath = stockIconUrl({ game, character });
  const icon = await iconPicture(iconPath);
  return renderOg({
    label: GAMES[game].short,
    section: "learn",
    accent: GAME_COLOR[game],
    // A missing icon because its fetch failed or timed out is kept the usual hour, not a week (round 1247).
    cacheControl: icon || !iconPath ? WEEK : undefined,
    subject: icon ? (
      // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img>
      <img src={icon} alt="" width={320} height={320} />
    ) : (
      <div style={{ ...DISPLAY, display: "flex", fontSize: 340 }}>{name.charAt(0)}</div>
    ),
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Title display text={name} width={530} height={250} max={124} />
        <div style={{ display: "flex", fontSize: 38, lineHeight: 1.3, color: MUTED }}>Guides, combos, tech and matchups</div>
      </div>
    ),
  });
}
