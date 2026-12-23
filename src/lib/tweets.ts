// Reads a tweet for its card in a post (see tweetCard.ts). One copy shared by every server for an hour,
// so a popular post doesn't ask X again for each visitor.
import "server-only";
import { cacheLife } from "next/cache";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";
import { toTweetCard, tweetDataUrl, tweetNotShared, type TweetCard } from "./tweetCard";

const GONE = new Set(["TweetTombstone", "TweetUnavailable"]);

/** The tweet's card, or null when X has no such tweet or won't share it (deleted, private, hidden, age-restricted). Throws when X can't be reached. */
export async function getTweetCard(id: string): Promise<TweetCard | null> {
  return orThrow(await keptTweetCard(id));
}

/** The kept part of `getTweetCard`. X failing to answer isn't thrown in here (round 1617, as in rounds 1550 and 1610,
 *  lib/savedRead.ts): Next.js logs an error thrown inside a kept answer as a page error even though both callers
 *  (the /api/tweet route and the Feed's post cards) catch it. A card never has an `unreadable` field, so it can't
 *  look like the failure marker. */
async function keptTweetCard(id: string): Promise<TweetCard | null | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  try {
    const card = await readTweetCard(id);
    if (card) cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
    else cacheLife("minutes"); // gone, not out yet or not shared: asked again soon (rounds 631, 1599)
    return card;
  } catch (e) {
    cacheLife("seconds"); // not kept: the next visitor tries again
    return unreadable(`X tweet data unreadable: ${errorText(e)}`);
  }
}

async function readTweetCard(id: string): Promise<TweetCard | null> {
  const res = await fetch(tweetDataUrl(id), { signal: AbortSignal.timeout(5000) });
  if (tweetNotShared(res.status)) return null;
  if (!res.ok) throw new Error(`X tweet data: ${res.status}`);
  const raw = (await res.json().catch(() => null)) as { __typename?: string } | null;
  const card = toTweetCard(raw);
  if (card) return card;
  // An answer we don't recognize isn't kept as "no tweet" for everyone (round 631).
  if (!raw || !GONE.has(raw.__typename ?? "")) throw new Error("X tweet data: unexpected answer");
  return null;
}
