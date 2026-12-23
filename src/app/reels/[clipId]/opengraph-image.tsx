// Link preview for a Reels clip: the clip's own picture in a clear frame, with its title and channel beside it.
// Read as a guest, so hidden clips and blocked channels get the generic card.
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { GAMES, isGameKey } from "@/lib/games";
import { BRAND, clip, DARK, fetchImage, GAME_COLOR, MUTED, NO_STORE, OG_SIZE, OG_TYPE, oneLine, renderOg, SHORT_CARD, siteCard, Title } from "@/lib/ogCard";
import { createGuestClient, hasSupabase } from "@/lib/supabase/guest";

export const alt = "A clip on Smashy Reels";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

type Row = { title: string; game: string; platform: string; channel_login: string; channel_name: string | null; view_count: number; thumbnail_url: string | null };

/** The play button laid over the picture. */
function Play({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: 4, background: "#ffffff", alignItems: "center", justifyContent: "center" }}>
      <svg width={size * 0.42} height={size * 0.48} viewBox="0 0 32 36" style={{ marginLeft: size * 0.08 }}>
        <path d="M0 0 L32 18 L0 36 Z" fill={DARK} />
      </svg>
    </div>
  );
}

export default async function Image({ params }: { params: Promise<{ clipId: string }> }) {
  const clipId = decodeURIComponent((await params).clipId);
  if (!/^[\w-]{1,120}$/.test(clipId) || !hasSupabase()) return siteCard();
  const { data, error } = await createGuestClient()
    .from("reels")
    .select("title, game, platform, channel_login, channel_name, view_count, thumbnail_url")
    .eq("clip_id", clipId)
    .maybeSingle();
  if (error) return siteCard(NO_STORE); // a busy database isn't "no such clip": don't keep this card (round 634)
  const reel = data as Row | null;
  if (!reel) return siteCard();

  const game = isGameKey(reel.game) ? reel.game : null;
  const accent = game ? GAME_COLOR[game] : BRAND;
  const title = clip(reel.title || "Untitled clip", 90);
  const views = new Intl.NumberFormat("en-US", { notation: "compact" }).format(reel.view_count);
  const picture = await fetchImage(reel.thumbnail_url);
  // A clip with a picture whose download failed or was slow is drawn as an empty frame: keep that card only a few
  // minutes, so the next preview request draws the picture instead of an hour of the empty frame (round 1374).
  const missedPicture = !!reel.thumbnail_url && !picture;
  // YouTube clips are Shorts: YouTube's picture is 4:3 with the tall video in the middle, so a tall frame crops
  // to just the video. Twitch clips are wide.
  const tall = reel.platform === "youtube";
  const frame = tall ? { width: 354, height: 630 } : { width: 560, height: 315 };
  const edge = tall ? 740 : 575;

  return renderOg({
    cacheControl: missedPicture ? SHORT_CARD : undefined,
    label: [game ? GAMES[game].short : null, "Clip"].filter(Boolean).join(" · "),
    accent,
    section: "watch",
    edge,
    subject: (
      <div style={{ display: "flex", position: "relative", alignItems: "center", justifyContent: "center", ...frame, background: DARK, overflow: "hidden" }}>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img>
          <img src={picture} alt="" width={frame.width} height={frame.height} style={{ position: "absolute", left: 0, top: 0, width: frame.width, height: frame.height, objectFit: "cover" }} />
        )}
        <Play size={96} />
      </div>
    ),
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Title text={title} width={edge - 130} height={270} max={80} min={36} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ ...oneLine, fontSize: 38, fontWeight: 700 }}>{reel.channel_name ?? reel.channel_login}</div>
          <div style={{ display: "flex", fontSize: 34, color: MUTED }}>{`${views} views`}</div>
        </div>
      </div>
    ),
  });
}
