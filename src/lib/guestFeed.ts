// What a guest's Feed shows, the same for every guest (in their region), so it's kept a few minutes and shared by
// every server instead of built on each visit: the first page of For You (round 567), and the newest posts (round
// 1053), shown when For You has nothing from the last 30 days instead of an empty page with a "see all posts" button.
//
// Round 1600: a failed database read (a timeout when the database is busy) used to be thrown inside the kept answer,
// which Next.js logs as an uncaught page error even though the home page catches it (For You falls back to the newest
// posts; the newest posts fall back to nothing). Now the kept part logs one warning and keeps round 1550's marker
// (`savedRead.ts`) for a few seconds, and the plain function throws the same kind of error outside the kept answer.
import { cacheLife } from "next/cache";
import { getFeed, getForYouFeed, type FeedGame } from "./posts";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";

type ForYouPage = Awaited<ReturnType<typeof getForYouFeed>>;
type NewestPage = Awaited<ReturnType<typeof getFeed>>;

// Every 5 minutes, not every minute: each refresh is a paid cache save (round 1454).
const GUEST_FEED_LIFE = { stale: 60, revalidate: 300, expire: 3600 };

export async function getGuestForYouFeed(game: FeedGame | undefined, region: string | null): Promise<ForYouPage> {
  return orThrow(await keptGuestForYouFeed(game, region)).feed;
}

export async function getGuestNewestFeed(game: FeedGame | undefined): Promise<NewestPage> {
  return orThrow(await keptGuestNewestFeed(game)).feed;
}

/** The kept part of `getGuestForYouFeed`. Wrapped in `{ feed }` so an answer can't be mistaken for the marker. */
async function keptGuestForYouFeed(game: FeedGame | undefined, region: string | null): Promise<{ feed: ForYouPage } | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  try {
    const feed = await getForYouFeed({ game, page: 0, userId: null, region });
    cacheLife(GUEST_FEED_LIFE);
    return { feed };
  } catch (e) {
    cacheLife("seconds");
    return unreadable(`Guest For You feed unreadable: ${errorText(e)}`);
  }
}

/** The kept part of `getGuestNewestFeed`. */
async function keptGuestNewestFeed(game: FeedGame | undefined): Promise<{ feed: NewestPage } | Unreadable> {
  "use cache: remote";
  try {
    const feed = await getFeed({ game, userId: null });
    cacheLife(GUEST_FEED_LIFE);
    return { feed };
  } catch (e) {
    cacheLife("seconds");
    return unreadable(`Guest newest feed unreadable: ${errorText(e)}`);
  }
}
