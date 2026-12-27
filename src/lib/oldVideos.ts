// Members' older videos and the database plan's data limit (round 1670). December 2026 had about 130 MB of the free
// plan's 5 GB left until 2027-01-07. The videos posted before Cloudflare R2 was in use (saved paths without "r2:") are
// on Supabase until someone watches them, and Reels plays by itself as people scroll. So Reels leaves them out until the
// new month (Matthew's choice); they stay on their posts, where nothing loads until someone presses play. From then on
// the daily job moves whatever is left (moveOldVideos in videoHome.ts), and Reels shows them again for the days they
// missed, or they'd have been too old for it by then. After 2027-02-07 this file and what uses it can be removed.

const DAY_MS = 86_400_000;
const HELD_FROM = Date.UTC(2026, 11, 27);
export const OLD_VIDEOS_HELD_UNTIL = Date.UTC(2027, 0, 8);
/** How far back Reels takes members' videos from. */
const REEL_DAYS = 30;

/** Which members' videos Reels may show at `now`: posted after `since`, and whether the older, unmoved ones are left out. */
export function reelVideoWindow(now: number): { since: number; holdOld: boolean } {
  const holdOld = now < OLD_VIDEOS_HELD_UNTIL;
  const givesBack = !holdOld && now < OLD_VIDEOS_HELD_UNTIL + REEL_DAYS * DAY_MS;
  return { since: now - REEL_DAYS * DAY_MS - (givesBack ? OLD_VIDEOS_HELD_UNTIL - HELD_FROM : 0), holdOld };
}
