import { describe, expect, it } from "vitest";
import { withOwnPresses } from "@/components/reels/ownPresses";

describe("your likes in Reels, read from the server a moment late", () => {
  it("keeps a like tapped after the list was asked for", () => {
    expect([...withOwnPresses(["a"], new Map([["b", true]]))]).toEqual(["a", "b"]);
  });
  it("keeps an unlike too", () => {
    expect([...withOwnPresses(["a", "b"], new Map([["a", false]]))]).toEqual(["b"]);
  });
  it("is the server's list when nothing was tapped", () => {
    expect([...withOwnPresses(["a", "b"], new Map())]).toEqual(["a", "b"]);
  });
});
