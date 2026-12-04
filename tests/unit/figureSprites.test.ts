// The painted figures (round 1041): every outlines file that has pictures has one for each frame it has an outline for,
// on a sheet that exists, inside the sheet. Skipped where the files aren't there (the public copy).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Outlines } from "@/lib/outlines";

const DIRS = ["public/outlines/melee", "public/outlines/melee/kill", "public/outlines/melee/moves"];
const files = DIRS.flatMap((d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((n) => n.endsWith(".json")).map((n) => path.join(d, n)) : []));

describe("painted figures", () => {
  it.skipIf(!files.length)("has a picture for every outline frame, on a sheet that's there", () => {
    let pictures = 0;
    for (const file of files) {
      const o = JSON.parse(fs.readFileSync(file, "utf8")) as Outlines;
      if (!o.sprites) continue;
      const dir = path.dirname(file);
      for (const sheet of o.sprites.sheets) expect(fs.existsSync(path.join(dir, sheet.split("?")[0])), `${file}: ${sheet}`).toBe(true);
      for (const [state, frames] of Object.entries(o.states)) {
        const pics = o.sprites.frames[state];
        expect(pics?.length, `${file} ${state}`).toBe(frames.length);
        frames.forEach((loops, i) => {
          const at = pics[i];
          if (!loops.length) return;
          expect(at, `${file} ${state} ${i + 1}`).not.toBe(0);
          if (!at) return;
          const [sheet, x, y, w, h] = at;
          expect(sheet).toBeLessThan(o.sprites!.sheets.length);
          expect(x + w).toBeLessThanOrEqual(2048);
          expect(y + h).toBeLessThanOrEqual(8192);
          pictures++;
        });
      }
    }
    expect(pictures).toBeGreaterThan(0);
  });
});
