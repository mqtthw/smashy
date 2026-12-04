// Pokémon Stadium's transformations in the replay player (round 1121), from the decomp's gr/grpstadium.c
// (grStadium_801D4548's state machine, grStadium_801D1840's squash and rise) and the replay's stage events.
//
// Slippi stamps a stage event when the game sets the state (`event`) and the form it's going to (`transformation`:
// 3 fire, 4 grass, 5 normal, 6 rock, 9 water). Once the big screen shows the new form (event 3) the rest is fixed: the
// old terrain starts shrinking 302 frames later (event 4), the new one starts rising 181 frames after that (event 5),
// and 121 frames after that the old one is gone (event 6). The replay's own events are used where it has them.

/**
 * The form the big screen shows on `frame` (round 1125), or null for its everyday picture: the game puts the next form's
 * picture up when it chooses it (state 2, one frame before event 3, so 303 frames before event 4) for 600 frames
 * (grPStadium_YakumonoParam +0x28, read from GrPs.dat's yakumono_param).
 */
export function stadiumScreen(cycles: StadiumCycle[], frame: number): number | null {
  for (const c of cycles) if (frame >= c.f4 - 303 && frame < c.f4 - 303 + 600) return c.to;
  return null;
}

/** The live stage file of each form (tools/melee-disc/build-live-stages.mjs). */
export const FORM_KEYS: Record<number, string> = { 3: "stadiumFire", 4: "stadiumGrass", 5: "stadiumNormal", 6: "stadiumRock", 9: "stadiumWater" };

/** One change of form: from `from` to `to`, its event frames in the replay's own frame numbering (0 = first frame). */
export type StadiumCycle = { from: number; to: number; f4: number; f5: number; f6: number };

/** A form drawn over the stadium on a frame: its file, its squash (`sy`) and lift (`ty`), and its animation frame. */
export type StadiumForm = { key: string; sy: number; ty: number; frame: number };

/** The cycles from a replay's stage events ({ frame (0 = first frame), event, transformation }), in order. */
export function stadiumCycles(events: { frame: number; event: number; transformation: number }[]): StadiumCycle[] {
  const out: StadiumCycle[] = [];
  let current = 5;
  let open: { to: number; f3: number; f4?: number; f5?: number; f6?: number } | null = null;
  const close = () => {
    if (!open) return;
    const f4 = open.f4 ?? open.f3 + 302;
    const f5 = open.f5 ?? f4 + 181;
    const f6 = open.f6 ?? f5 + 121;
    out.push({ from: current, to: open.to, f4, f5, f6 });
    current = open.to;
    open = null;
  };
  for (const e of [...events].sort((a, b) => a.frame - b.frame)) {
    if (e.event === 3) {
      close();
      open = { to: e.transformation, f3: e.frame };
    } else if (open && e.event === 4) open.f4 = e.frame;
    else if (open && e.event === 5) open.f5 = e.frame;
    else if (open && e.event === 6) {
      open.f6 = e.frame;
      close();
    }
  }
  close();
  return out;
}

/**
 * The forms to draw on `frame` (grpstadium.c grStadium_801D1840): the old terrain squashes to 0.05 high over 120
 * frames from event 4 and holds; from event 5 the new one grows from 0.05 over 120 frames, rising from 10 below over the
 * first 60, while the old one sinks 10 over the last 60 (its animation frozen); from event 6 only the new one is left.
 */
export function stadiumForms(cycles: StadiumCycle[], frame: number): StadiumForm[] {
  let kind = 5;
  let since = 0; // the frame the current form's animation started
  for (const c of cycles) {
    if (frame < c.f4 + 1) break;
    const old = FORM_KEYS[c.from] ?? FORM_KEYS[5];
    const next = FORM_KEYS[c.to] ?? FORM_KEYS[5];
    if (frame < c.f5) {
      const n = frame - c.f4;
      return [{ key: old, sy: n >= 120 ? 0.05 : 1 - (n * 0.95) / 120, ty: 0, frame: frame - since }];
    }
    if (frame < c.f6) {
      const f = frame - c.f5;
      return [
        { key: old, sy: 0.05, ty: f <= 60 ? 0 : (-10 * (f - 60)) / 60, frame: c.f5 - since },
        { key: next, sy: 0.05 + (0.95 * f) / 120, ty: f < 60 ? -10 * (1 - f / 60) : 0, frame: f },
      ];
    }
    kind = c.to;
    since = c.f5;
  }
  return [{ key: FORM_KEYS[kind] ?? FORM_KEYS[5], sy: 1, ty: 0, frame: frame - since }];
}
