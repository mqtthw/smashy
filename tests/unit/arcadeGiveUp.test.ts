import { describe, expect, it } from "vitest";
import { savedGaveUp, savedGuesses } from "@/lib/arcade";

// Round 1192: a daily puzzle can be given up; the flag is kept with the day's guesses.
describe("savedGaveUp", () => {
  it("is true only for the same day's give-up", () => {
    const stored = JSON.stringify({ day: 9, guesses: ["a"], gaveUp: true });
    expect(savedGaveUp(stored, 9)).toBe(true);
    expect(savedGaveUp(stored, 10)).toBe(false);
    expect(savedGuesses(stored, 9)).toEqual(["a"]);
  });
  it("is false without the flag or with nothing saved", () => {
    expect(savedGaveUp(JSON.stringify({ day: 9, guesses: [] }), 9)).toBe(false);
    expect(savedGaveUp("", 9)).toBe(false);
    expect(savedGaveUp("not json", 9)).toBe(false);
  });
});
