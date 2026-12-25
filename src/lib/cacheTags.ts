// Tags on shared kept answers that more than one file clears or reads (their old homes still export them).

/**
 * Tag on shared copies built from the majors list (round 634): an admin hiding, featuring or editing a
 * major calls updateTag(MAJORS_TAG), so every server drops them at once instead of up to hours later.
 */
export const MAJORS_TAG = "majors";
/** Who claimed which start.gg player: linking start.gg, unlinking it and turning stats on or off clear it at once. */
export const CLAIMS_TAG = "startgg-claims";
/** Which events have a ruleset attached: attaching one clears it. */
export const EVENT_RULESETS_TAG = "event-ruleset-targets";
/** Which events someone said they're going to: a first answer to an event clears it. */
export const EVENT_RSVPS_TAG = "event-rsvp-refs";
/** Which majors have a top 8 VOD: adding or approving one clears it. */
export const MAJOR_VODS_TAG = "major-vod-majors";
/** Which events count toward a season: adding one clears it. */
export const SEASON_EVENTS_TAG = "season-event-refs";
