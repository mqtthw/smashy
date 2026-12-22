// Profile badges (rounds 1594 and 1595): small rewards on a player's profile for bringing players in and for
// adding to the site (running brackets, adding VODs, suggestions an admin approved). Posts and comments are
// left out on purpose: counting them would reward volume, not quality. Never money, and no leaderboard. The counts come from the database's profile_credits()
// (nobody can write their own); this file only decides which badge a count earns. Pure, so it's unit-tested.

/** What can earn a badge. Each is a count the database already keeps honestly. */
export const BADGE_TRACKS = ["champion", "played", "invited", "hosted", "vods", "helped"] as const;
export type BadgeTrack = (typeof BADGE_TRACKS)[number];

/** The counts at which each track's three badges are earned, lowest first. */
export const BADGE_TIERS: Record<BadgeTrack, readonly [number, number, number]> = {
  champion: [1, 3, 10], // Smashy's own online brackets they won, with 4 or more entrants (round 1615)
  played: [1, 5, 20], // Smashy's own online brackets they played a set in
  invited: [1, 5, 25], // players who joined through your invite link and set up a profile
  hosted: [1, 5, 25], // brackets you ran on Smashy that finished, with 4 or more entrants
  vods: [1, 10, 50], // sets you added a video to, plus your approved major VODs
  helped: [1, 5, 25], // your suggestions an admin approved (history moments, major fixes, ideas, clips)
};

export type Credits = Record<BadgeTrack, number>;
export type Badge = { track: BadgeTrack; tier: 1 | 2 | 3; count: number; next: number | null };

/** The database's answer, made safe: anything that isn't a whole number of zero or more counts as 0. */
export function parseCredits(raw: unknown): Credits {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out = {} as Credits;
  for (const track of BADGE_TRACKS) {
    const n = o[track];
    out[track] = typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  return out;
}

/** The count the next badge on this track needs, or null at the top. */
export function nextTier(track: BadgeTrack, count: number): number | null {
  return BADGE_TIERS[track].find((at) => at > count) ?? null;
}

/** One badge per track at most: the highest one the count has reached. */
export function earnedBadges(credits: Credits): Badge[] {
  const out: Badge[] = [];
  for (const track of BADGE_TRACKS) {
    const count = credits[track];
    const reached = BADGE_TIERS[track].filter((at) => count >= at).length;
    if (reached > 0) out.push({ track, tier: reached as 1 | 2 | 3, count, next: nextTier(track, count) });
  }
  return out;
}
