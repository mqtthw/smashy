// Link preview for a post: who wrote it and what they said.
// Read as a guest, so teen posts (signed-in only) and removed posts get the generic card instead,
// the same card as a post that doesn't exist (a preview never reveals that a teen posted).
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { GAMES, isGameKey } from "@/lib/games";
import { BRAND, clip, GAME_COLOR, Letter, MUTED, OG_SIZE, OG_TYPE, NO_STORE, oneLine, renderOg, SHORT_CARD, siteCard, Title } from "@/lib/ogCard";
import { createGuestClient, hasSupabase } from "@/lib/supabase/guest";
import { isUuid } from "@/lib/siteMeta";
import { postImageForCard } from "@/lib/postImages";
import { POST_VIDEOS_BUCKET } from "@/lib/postVideoLinks";
import { clipPictureForCard, getClipPreview, twitchClipIdIn, withoutLinks } from "@/lib/postPreview";

export const alt = "A post on Smashy";
import { hideInlineSpoilers } from "@/lib/spoilerText";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

type Row = {
  body: string;
  title: string | null;
  spoiler: boolean;
  game: string;
  parent_id: string | null;
  author: { tag: string; handle: string; home_city: string | null } | null;
  images: { path: string; position: number }[];
  videos: { poster_path: string | null }[];
};

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id) || !hasSupabase()) return siteCard();
  const { data, error } = await createGuestClient()
    .from("posts")
    .select("body, title, spoiler, game, parent_id, author:profiles!posts_author_id_fkey ( tag, handle, home_city ), images:post_images ( path, position ), videos:post_videos ( poster_path )")
    .eq("id", id)
    .is("removed_at", null)
    .maybeSingle();
  if (error) return siteCard(NO_STORE); // a busy database isn't "no such post" (round 634)
  const post = data as Row | null;
  if (!post?.author) return siteCard(SHORT_CARD);

  const game = isGameKey(post.game) ? post.game : null;
  const accent = game ? GAME_COLOR[game] : BRAND;
  // The first photo (read as a guest above, so only photos anyone may see) fills the plane beside the words.
  const first = [...(post.images ?? [])].sort((a, b) => a.position - b.position)[0];
  // Spoilers stay hidden in link previews too (no text, no photo); ||hidden bits|| are blacked out.
  // A video post (no photos) uses the video's still picture; the guest read only sees finished videos.
  const poster = post.videos?.[0]?.poster_path ?? null;
  // A Twitch clip link and nothing of Smashy's own to show (round 459): the clip's picture and title.
  const clipId = !post.spoiler && !first && !poster && !post.title ? twitchClipIdIn(hideInlineSpoilers(post.body)) : null;
  const preview = clipId ? await getClipPreview(clipId) : null;
  const background = post.spoiler
    ? null
    : first
      ? await postImageForCard(first.path)
      : poster
        ? await postImageForCard(poster, POST_VIDEOS_BUCKET)
        : preview
          ? await clipPictureForCard(preview.thumbnail)
          : null;
  // Raw links read badly on the card: the words around them, else the clip's title.
  const words = post.spoiler ? "" : withoutLinks(hideInlineSpoilers(post.title ?? post.body));
  const text = post.spoiler ? "Spoiler: tap to read on Smashy" : preview ? (words || `${preview.title} · ${preview.channel}`) : words || hideInlineSpoilers(post.title ?? post.body);
  // Words get most of the card, unless there's a picture to show beside them.
  const edge = background ? 690 : 900;
    const body = clip(text, background ? 120 : 190);
  const where = [`@${post.author.handle}`, post.author.home_city].filter(Boolean).join(" · ");

  return renderOg({
    cacheControl: SHORT_CARD,
    label: [game ? GAMES[game].short : null, preview ? "Twitch clip" : post.parent_id ? "Reply" : "Post"].filter(Boolean).join(" · "),
    accent,
    section: post.title ? "discuss" : "feed",
    edge,
    picture: background,
    subject: background ? null : <Letter name={post.author.tag} size={260} />,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
        <Title text={body} width={edge - 150} height={290} max={76} min={34} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ ...oneLine, fontSize: 38, fontWeight: 700 }}>{clip(post.author.tag, 30)}</div>
          <div style={{ ...oneLine, fontSize: 32, color: MUTED }}>{where}</div>
        </div>
      </div>
    ),
  });
}
