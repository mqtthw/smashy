// A guest's newest posts (round 1053): what the Feed shows a visitor when For You has nothing from the last 30 days,
// instead of an empty page with a "see all posts" button. The same for every guest, so it's kept for a minute and
// shared by every server, like getGuestForYouFeed.
import { cacheLife } from "next/cache";
import { getFeed, type FeedGame } from "./posts";

export async function getGuestNewestFeed(game: FeedGame | undefined) {
  "use cache: remote";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 }); // every 5 minutes, not every minute: each refresh is a paid cache save (round 1454)
  return getFeed({ game, userId: null });
}
