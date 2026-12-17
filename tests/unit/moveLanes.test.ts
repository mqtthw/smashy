import { describe, expect, it } from "vitest";
import { laneSegments } from "@/lib/moveLanes";

const names: Record<number, string> = { 14: "Standing", 20: "Dash", 178: "Shield", 179: "Shield", 180: "Shield", 39: "Crouch" };
const label = (state: number[]) => (i: number) => names[state[i]] ?? null;

describe("laneSegments (round 1530)", () => {
  it("joins frames of one move and splits where the move changes", () => {
    const state = [14, 14, 20, 20, 20, 39];
    const present = state.map(() => 1);
    expect(laneSegments(state.length, 0, 5, present, state, label(state))).toEqual([
      { start: 0, end: 1, label: "Standing" },
      { start: 2, end: 4, label: "Dash" },
      { start: 5, end: 5, label: "Crouch" },
    ]);
  });

  it("treats shield up, held and dropped as one Shield", () => {
    const state = [178, 179, 179, 180, 14];
    const present = state.map(() => 1);
    expect(laneSegments(state.length, 0, 4, present, state, label(state))).toEqual([
      { start: 0, end: 3, label: "Shield" },
      { start: 4, end: 4, label: "Standing" },
    ]);
  });

  it("breaks the run between stocks and keeps the window inside the replay", () => {
    const state = [20, 20, 20, 20, 20];
    const present = [1, 1, 0, 1, 1];
    expect(laneSegments(state.length, -10, 99, present, state, label(state))).toEqual([
      { start: 0, end: 1, label: "Dash" },
      { start: 3, end: 4, label: "Dash" },
    ]);
  });

  it("asks for a name only where the action state changes", () => {
    const state = [14, 14, 14, 14, 20, 20, 20, 20];
    let asked = 0;
    laneSegments(state.length, 0, 7, state.map(() => 1), state, (i) => (asked++, names[state[i]]));
    expect(asked).toBe(2);
  });
});
