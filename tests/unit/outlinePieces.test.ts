// Mr. Game & Watch's outline pieces (round 1164, tools/melee-disc/outlineLib.mjs): a part's outline piece shows only
// with the look of that part that's picked. Before, every one was drawn all the time, as white blocks on him.
import { describe, expect, it } from "vitest";
import { hiddenMeshes } from "../../tools/melee-disc/outlineLib.mjs";

describe("hiddenMeshes", () => {
  const parts = { full: [[[0]], [[5], [6]]], low: [[[9]], [[10], [11]]], outline: [[[1]], [[7], [8]]] };
  it("hides the outline pieces of looks that aren't picked", () => {
    expect([...hiddenMeshes(parts, { 0: 0, 1: -1 })].sort((a: number, b: number) => a - b)).toEqual([5, 6, 7, 8, 9, 10, 11]);
    expect([...hiddenMeshes(parts, { 0: 0, 1: 1 })].sort((a: number, b: number) => a - b)).toEqual([5, 7, 9, 10, 11]);
  });
  it("works for a character with no outline pieces", () => {
    expect([...hiddenMeshes({ full: parts.full, low: parts.low }, { 0: 0, 1: 0 })].sort((a: number, b: number) => a - b)).toEqual([6, 9, 10, 11]);
  });
});
