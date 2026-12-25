// The heart, repost and emoji buttons on a bad connection: what they go back to when presses fail.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/feed-actions", () => ({}));

const { sendPress } = await import("@/components/feed/LikeButton");
const { putBackReaction, withReaction } = await import("@/components/feed/ReactionBar");

/** A request that's answered when the test says so. */
function request() {
  let answer!: (ok: boolean) => void;
  const done = new Promise<boolean>((r) => (answer = r));
  return { send: () => done, answer };
}
const off = { liked: false, count: 5 };
const on = { liked: true, count: 6 };

describe("sendPress", () => {
  it("one press: stays when saved, goes back when not", async () => {
    expect(await sendPress("a", off, on, async () => true)).toBeNull();
    expect(await sendPress("a", off, on, async () => false)).toEqual(off);
  });
  it("two presses that both fail end up as the server has it", async () => {
    const [one, two] = [request(), request()];
    const first = sendPress("b", off, on, one.send);
    const second = sendPress("b", on, off, two.send);
    one.answer(false);
    expect(await first).toBeNull(); // the newer press decides
    two.answer(false);
    expect(await second).toEqual(off);
  });
  it("a saved press is what a later failed one goes back to", async () => {
    const [one, two] = [request(), request()];
    const first = sendPress("c", off, on, one.send);
    const second = sendPress("c", on, off, two.send);
    one.answer(true);
    expect(await first).toBeNull();
    two.answer(false);
    expect(await second).toEqual(on);
  });
  it("starts fresh once nothing is waiting, even after an error", async () => {
    await expect(sendPress("d", off, on, async () => { throw new Error("NEXT_REDIRECT"); })).rejects.toThrow();
    const now = { liked: false, count: 9 };
    expect(await sendPress("d", now, on, async () => false)).toEqual(now);
  });
});

describe("emoji chips", () => {
  const fire = { key: "🔥", count: 3, mine: false, scene: null };
  const goat = { key: "🐐", count: 1, mine: true, scene: null };
  it("adds and takes back one emoji", () => {
    expect(withReaction([fire], { key: "🔥", on: true })).toEqual([{ ...fire, count: 4, mine: true }]);
    expect(withReaction([fire, goat], { key: "🐐", on: false })).toEqual([fire]);
    expect(withReaction([], { key: "💀", on: true })).toEqual([{ key: "💀", count: 1, mine: true, scene: null }]);
  });
  it("a failed emoji goes back alone, in its place", () => {
    const both = withReaction(withReaction([fire], { key: "🔥", on: true }), { key: "💀", on: true });
    expect(putBackReaction(both, "🔥", [fire])).toEqual([fire, { key: "💀", count: 1, mine: true, scene: null }]);
    expect(putBackReaction(both, "💀", [fire])).toEqual([{ ...fire, count: 4, mine: true }]);
    expect(putBackReaction([fire], "🐐", [goat, fire])).toEqual([goat, fire]);
  });
});
