// The weekly "Clips of the week" post (round 1679): each clip plays under its own name, instead of a list of long links.
// In a list the first one shows and the rest open with a tap; the post's own page shows them all.
import Link from "next/link";
import EmbedPlayer from "@/components/highlights/EmbedPlayer";
import type { WeekClip } from "@/lib/clipsOfWeekPost";
import { playerLinks, tweetLinks } from "@/lib/embeds";
import type { PostVideo } from "@/lib/postVideoLinks";
import { clipUrl, type ReelPlatform } from "@/lib/reelLinks";
import LinkifiedText from "./LinkifiedText";
import MoreClips from "./MoreClips";
import PostVideoPlayer from "./PostVideoPlayer";
import TweetEmbed from "./TweetEmbed";

/** A clip with what plays it: the video uploaded to its post, or where its Reels clip is. Neither: just its name, as a link. */
export type PlayableClip = WeekClip & { video: PostVideo | null; platform: ReelPlatform | null };

function Player({ clip }: { clip: PlayableClip }) {
  if (clip.video) return <PostVideoPlayer video={clip.video} />;
  const link = clip.videoUrl ?? (clip.reelId && clip.platform ? clipUrl({ platform: clip.platform, clipId: clip.reelId }) : null);
  if (!link) return null;
  const [player] = playerLinks(link, 1);
  if (player) return <div className="mt-2"><EmbedPlayer embed={player} /></div>;
  const [tweet] = tweetLinks(link, 1);
  return tweet ? <div className="mt-2"><TweetEmbed id={tweet.id} href={tweet.href} /></div> : null;
}

export default function WeekClips({ intro, clips, players, full }: { intro: string; clips: PlayableClip[]; players?: readonly string[]; full: boolean }) {
  const items = clips.map((c) => (
    <li key={c.href} className="mt-3">
      <div className="break-words">
        <Link href={c.href} className="font-semibold hover:underline">{c.words}</Link>{" "}
        <span className="text-muted [&_p]:inline">· <LinkifiedText text={c.by} players={players} /></span>
      </div>
      <Player clip={c} />
    </li>
  ));
  return (
    <div className="mt-1">
      <p>{intro}</p>
      <ol>{full ? items : items[0]}</ol>
      {!full && items.length > 1 && <MoreClips n={items.length - 1}>{items.slice(1)}</MoreClips>}
    </div>
  );
}
