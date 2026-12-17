// Setting up a controller Smashy doesn't know (round 1395, on /controller): the player presses each GameCube button
// and pushes each stick when asked, and what moved is saved as the controller's layout (lib/gcController.ts
// `PadLayout`). Pure: readings in, a layout out.
import type { GCButton, PadLayout } from "@/lib/gcController";

/** A raw reading of a controller the browser lists: each axis, and each button's value (0 to 1). */
export type Raw = { axes: number[]; buttons: number[] };

export type SetupStep = { kind: "button"; button: GCButton } | { kind: "axis"; what: "stick" | "c"; way: "right" | "up" };

export const SETUP_STEPS: SetupStep[] = [
  ...(["a", "b", "x", "y", "z", "l", "r", "start", "up", "down", "left", "right"] as const).map((button) => ({ kind: "button" as const, button })),
  { kind: "axis", what: "stick", way: "right" },
  { kind: "axis", what: "stick", way: "up" },
  { kind: "axis", what: "c", way: "right" },
  { kind: "axis", what: "c", way: "up" },
];

/** What a step saw: a button, an axis that moved (and how far), or a d-pad held in one axis. */
export type Seen = { button: number } | { axis: number; by: number } | { hat: number };

const PRESS = 0.5;
const MOVE = 0.5;

/** The biggest change since the step began, or null when nothing has moved enough yet. */
export function seen(step: SetupStep, base: Raw, now: Raw): Seen | null {
  const button = now.buttons.findIndex((v, i) => v >= PRESS && (base.buttons[i] ?? 0) < PRESS);
  let axis = -1;
  let by = 0;
  now.axes.forEach((v, i) => {
    const d = v - (base.axes[i] ?? 0);
    if (Math.abs(d) > Math.abs(by)) {
      by = d;
      axis = i;
    }
  });
  const isDpad = step.kind === "button" && ["up", "down", "left", "right"].includes(step.button);
  // A d-pad read as one axis rests outside -1..1 and jumps inside it when pressed.
  if (isDpad && axis >= 0 && Math.abs(base.axes[axis] ?? 0) > 1.01 && Math.abs(now.axes[axis]) <= 1.01) return { hat: axis };
  if (step.kind === "button") {
    // L and R: an analog trigger moves an axis before its click; take the axis, the click is found too if it comes.
    if ((step.button === "l" || step.button === "r") && axis >= 0 && Math.abs(by) >= 0.8 && Math.abs(base.axes[axis] ?? 0) <= 1.01) return { axis, by };
    return button >= 0 ? { button } : null;
  }
  return axis >= 0 && Math.abs(by) >= MOVE ? { axis, by } : null;
}

/** Whether the controller is back at rest (so the next step doesn't take the last one's push). */
export function atRest(base: Raw, now: Raw): boolean {
  return now.buttons.every((v, i) => v < PRESS || (base.buttons[i] ?? 0) >= PRESS) && now.axes.every((v, i) => (Math.abs(base.axes[i] ?? 0) > 1.01 ? Math.abs(v) > 1.01 : Math.abs(v - (base.axes[i] ?? 0)) < 0.3));
}

/** Adds what one step saw to the layout. `peak` is how far the axis went at most (for the stick's reach). */
export function addToLayout(layout: PadLayout, step: SetupStep, s: Seen, peak = 1): PadLayout {
  const next: PadLayout = { ...layout, buttons: { ...layout.buttons } };
  if (step.kind === "button") {
    if ("hat" in s) next.hat = s.hat;
    else if ("button" in s) next.buttons[step.button] = s.button;
    else if (step.button === "l") next.la = { axis: s.axis, flip: s.by < 0 };
    else if (step.button === "r") next.ra = { axis: s.axis, flip: s.by < 0 };
    return next;
  }
  if (!("axis" in s)) return next;
  const at = { axis: s.axis, flip: s.by < 0 };
  if (step.what === "stick") {
    next.stick = step.way === "right" ? [at, next.stick[1]] : [next.stick[0], at];
    // A stick that only reaches part of the way (a GameCube stick through some adapters) is stretched to full.
    if (step.way === "right") next.scale = Math.max(1, Math.min(2, 0.95 / Math.max(0.3, Math.abs(peak))));
  } else {
    const c = next.c ?? [{ axis: 2 }, { axis: 3, flip: true }];
    next.c = step.way === "right" ? [at, c[1]] : [c[0], at];
  }
  return next;
}

/** Where a set-up starts: nothing known yet, the sticks where most controllers have them. */
export const EMPTY_LAYOUT: PadLayout = { buttons: {}, stick: [{ axis: 0 }, { axis: 1, flip: true }], c: [{ axis: 2 }, { axis: 3, flip: true }] };
