// Guess the move's "Hitboxes only" (round 1162) asks with nothing but a move's hitboxes from the game files
// (public/outlines/melee/moves/<who>.json), so every move the quiz can ask about must have them there, starting on the
// frame the frame data says it hits.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MELEE_MOVES } from "@/lib/meleeMoves.data";

const dir = join(process.cwd(), "public/outlines/melee/moves");

describe.runIf(existsSync(dir))("Melee move hitboxes", () => {
  for (const [who, moves] of Object.entries(MELEE_MOVES)) {
    it(`${who}: every move has hitboxes from its first hit frame`, () => {
      const file = JSON.parse(readFileSync(join(dir, `${who}.json`), "utf8")) as { hits: Record<string, [number, number[][]][]> };
      for (const [move, data] of Object.entries(moves)) {
        const hits = file.hits[move];
        expect(hits?.length, `${who} ${move}`).toBeGreaterThan(0);
        expect(hits[0][0], `${who} ${move}`).toBe(data!.start);
      }
    });
  }
});
