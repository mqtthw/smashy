// Steadier playback (round 1134, Matthew: "work on frames so the replays look smoother"). The players moved the game on
// by the time since the last paint, 60 game frames a second. A screen's paints come every 16.7 ms only on average:
// one at 16.1 ms and the next at 17.3 ms is ordinary, so the count of game frames to move sometimes came out 0 and then
// 2, a frame shown twice and then one skipped: a stutter about once a second. Here the time between paints is learned
// (smoothed), snapped to the screen's real rate when it's close to a common one (60, 120 Hz, ...), and each paint counts
// as a whole number of the screen's refreshes. A 60 Hz screen then moves exactly one game frame a paint, a 120 Hz one
// exactly one every second paint, and a paint that came late (a dropped refresh) still catches up.

const RATES = [30, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240];

/** A pacer: give it the milliseconds since the last paint, get back the steadied milliseconds to play. */
export function framePacer(): (dt: number) => number {
  let avg = 1000 / 60;
  let seen = 0;
  const first: number[] = [];
  return (dt: number) => {
    if (!(dt > 0)) return 0;
    const capped = Math.min(dt, 250);
    // The first few paints set the pace outright (their middle one) (a 120 Hz phone mustn't play double speed while it learns); after
    // that, only paints near the usual pace teach it, slowly (a stall doesn't drag the rate down).
    if (seen < 7) {
      first.push(capped);
      avg = [...first].sort((x, y) => x - y)[Math.floor(first.length / 2)]; // the median: one slow first paint is ignored
    }
    else if (capped < avg * 1.6) avg = avg * 0.92 + capped * 0.08;
    seen++;
    let tick = avg;
    for (const hz of RATES) {
      const t = 1000 / hz;
      if (Math.abs(avg - t) / t < 0.05) {
        tick = t;
        break;
      }
    }
    return Math.max(1, Math.round(capped / tick)) * tick;
  };
}
