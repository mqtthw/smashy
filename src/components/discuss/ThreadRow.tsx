import Link from "next/link";
import GameBadge from "@/components/GameBadge";
import Avatar from "@/components/ui/Avatar";
import TimeAgo from "@/components/ui/TimeAgo";
import { characterName } from "@/lib/characters";
import { flairKey } from "@/components/feed/flairKey";
import { T } from "@/lib/i18n/client";
import type { Post } from "@/lib/posts";
import { hideInlineSpoilers } from "@/lib/spoilerText";
import Icon from "@/components/ui/Icon";

/**
 * A thread's text for its two-line preview (round 839): web addresses left out, since in two lines a
 * long YouTube or X link crowded out what the poster actually wrote. The thread itself shows them.
 */
export function excerpt(body: string): string {
  return body.replace(/(?:https?:\/\/|www\.)\S+/gi, " ").replace(/\s+/g, " ").trim();
}

/** One thread in a board: flair, title, a line of the text, who started it, and how much it's discussed. */
export default function ThreadRow({ post, now }: { post: Post; now: number }) {
  const matchup = post.game !== "general" && post.character
    ? `${characterName(post.game, post.character) ?? post.character}${post.vsCharacter ? ` vs ${characterName(post.game, post.vsCharacter) ?? post.vsCharacter}` : ""}`
    : null;
  const count = "flex items-center gap-1.5 tabular-nums";
  return (
    // One row of the board: the list around it is a single card with quiet lines between threads.
    <li>
      <Link href={`/post/${post.id}`} className="flex gap-3 px-4 py-3.5">
        <Avatar name={post.author.tag} src={post.author.avatarUrl} className="mt-0.5" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {/* A person's own words: never in capitals or slanted. */}
          <h2 className="font-sans text-[1.0625rem] font-bold leading-snug">{hideInlineSpoilers(post.title ?? "")}</h2>
          {!post.spoiler && excerpt(post.body) && <p className="line-clamp-2 text-sm text-muted">{hideInlineSpoilers(excerpt(post.body))}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted">
            {post.flair && <span className="badge border border-line font-normal"><T k={flairKey(post.flair)} /></span>}
            {post.game !== "general" && <GameBadge game={post.game} />}
            {matchup && <span className="badge border border-line font-normal">{matchup}</span>}
            {post.spoiler && <span className="badge border border-line font-normal"><T k="feed.compose.spoiler" /></span>}
            {/* On a phone this is always its own line, so every row reads the same way. */}
            <span className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
              <span className="min-w-0 truncate">{post.author.tag} · <TimeAgo at={post.createdAt} serverNow={now} /></span>
              <span className={`${count} ml-auto`}><Icon name="chat" /> {post.replyCount}</span>
              <span className={count}><Icon name="heart" /> {post.likeCount}</span>
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}
