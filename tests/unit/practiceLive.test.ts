// The running practice session (lib/practiceLive.ts): staying in step with other windows, and the timer's keys.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let leave: () => void = () => {};
vi.mock("react", () => ({ useSyncExternalStore: (subscribe: (l: () => void) => () => void, get: () => unknown) => ((leave = subscribe(() => {})), get()) }));

type Live = typeof import("@/lib/practiceLive");
const KEY = "smashy.practice.live";
let kept: Map<string, string>;
let full = false;
let live: Live;
/** A page showing the session opens, reads it, and goes away again. */
const look = () => {
  const v = live.useLive();
  leave();
  return v;
};

beforeEach(async () => {
  vi.resetModules();
  kept = new Map();
  full = false;
  vi.stubGlobal("window", {
    addEventListener: () => {},
    removeEventListener: () => {},
    localStorage: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error("full");
        kept.set(k, v);
      },
      removeItem: (k: string) => kept.delete(k),
    },
  });
  live = await import("@/lib/practiceLive");
});
afterEach(() => vi.unstubAllGlobals());

describe("coming back to a session", () => {
  it("sees one finished in another window, and can't bring it back", () => {
    live.startLive(null, "Practice");
    expect(look()).not.toBeNull();
    kept.delete(KEY); // saved and ended in the pop-out timer while nothing here was listening
    expect(look()).toBeNull();
    live.count("hits");
    expect(kept.has(KEY)).toBe(false);
  });
  it("sees counts made in another window", () => {
    live.startLive(null, "Practice");
    look();
    const other = JSON.parse(kept.get(KEY)!);
    other.counts[0].hits = 7;
    kept.set(KEY, JSON.stringify(other));
    expect(look()?.counts[0].hits).toBe(7);
  });
  it("keeps a session that storage couldn't hold", () => {
    full = true;
    live.startLive(null, "Practice");
    expect(look()?.blocks[0].title).toBe("Practice");
    expect(look()).not.toBeNull();
  });
});

describe("the timer's keys", () => {
  it("leaves Enter, Tab and other keys to the browser", () => {
    for (const k of ["Enter", "Tab", "Escape", "a"]) expect(live.timerKey(k, true)).toBeNull();
    expect([" ", "ArrowRight", "ArrowLeft"].map((k) => live.timerKey(k, false))).toEqual(["pause", "next", "back"]);
  });
  it("counts with J and K only in blocks that count", () => {
    expect(["j", "J", "k", "K"].map((k) => live.timerKey(k, true))).toEqual(["hits", "hits", "misses", "misses"]);
    expect(["j", "K"].map((k) => live.timerKey(k, false))).toEqual([null, null]);
  });
});
