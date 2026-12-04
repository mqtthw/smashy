// Melee's select-screen tiles in the trainers' pickers (round 1046): every character they offer has one.
import { describe, expect, it } from "vitest";
import { cssTile } from "@/lib/cssTile";
import { CSS_TILE_KEYS } from "@/lib/cssTiles.data";
import { CHARACTERS } from "@/lib/characters";
import { DI_VICTIMS } from "@/lib/diSurvival";
import { CHASERS, TECH_VICTIMS } from "@/lib/techChase.data";

describe("select-screen tiles", () => {
  it("covers Melee's 25 tiles with the site's character keys", () => {
    expect(CSS_TILE_KEYS).toHaveLength(25);
    const melee = new Set(CHARACTERS.melee.map((c) => c.key));
    for (const k of CSS_TILE_KEYS) expect(melee.has(k), k).toBe(true);
  });

  it("gives every character in the trainers' pickers a tile, Sheik her own painted one (round 1132)", () => {
    for (const k of [...DI_VICTIMS, ...CHASERS, ...TECH_VICTIMS]) expect(cssTile(k), k).not.toBeNull();
    expect(cssTile("fox")?.overlay).toBeNull();
    expect(cssTile("sheik")?.overlay).toBeNull();
    expect(cssTile("sheik")?.tile.backgroundPosition).toBe("100% 0%"); // the 27th cell, after the empty back
    expect(cssTile("sheik")?.tile.backgroundSize).toBe("2700% 100%");
    expect(cssTile("fox")?.tile.backgroundPosition).toBe(`${(13 / 26) * 100}% 0%`);
    expect(cssTile("not-a-character")).toBeNull();
  });
});
