// Link preview for a character page (round 1244): the fighter's stock icon, name and game in the menu-skin
// frame. Before this, character links showed the plain site card. Nothing here changes once made, so the
// card is kept a week on Vercel's network: each character is drawn about once a week at most.
import sharp from "sharp";
import { characterName } from "@/lib/characters";
import { GAMES, isGameKey } from "@/lib/games";
import { stockIconUrl } from "@/lib/mainBadge";
import { BRAND, fitWidth, GAME_COLOR, INK, OG_SIZE, OG_TYPE, Pill, renderOg, siteCard, SLANT, SURFACE } from "@/lib/ogCard";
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
    const png = await sharp(Buffer.from(await res.arrayBuffer())).resize(160, 160, { kernel: "nearest", fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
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
  const nameSize = fitWidth(name.toUpperCase(), 740, 120, 56);

  return renderOg({
    label: "Character",
    accent: GAME_COLOR[game],
    // A missing icon because its fetch failed or timed out is kept the usual hour, not a week (round 1247).
    cacheControl: icon || !iconPath ? WEEK : undefined,
    children: (
      <div style={{ display: "flex", alignItems: "center", gap: 44 }}>
        <div style={{ display: "flex", flexShrink: 0, width: 210, height: 210, alignItems: "center", justifyContent: "center", background: SURFACE, border: `3px solid ${BRAND}`, borderRadius: 4 }}>
          {icon ? (
            // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img>
            <img src={icon} alt="" width={160} height={160} />
          ) : (
            <div style={{ ...SLANT, display: "flex", fontSize: 120, color: BRAND }}>{name.charAt(0)}</div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div style={{ ...SLANT, display: "flex", fontSize: nameSize, color: "#ffffff", letterSpacing: 1, lineHeight: 1 }}>{name}</div>
          <div style={{ display: "flex" }}>
            <Pill color={GAME_COLOR[game]}>{GAMES[game].short}</Pill>
          </div>
          <div style={{ display: "flex", fontSize: 32, color: INK }}>Guides, combos, tech and matchups</div>
        </div>
      </div>
    ),
  });
}
