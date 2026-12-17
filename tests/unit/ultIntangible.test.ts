import { describe, expect, it } from "vitest";
import { intangibleAt, intangibleTint, partnerTint } from "@/lib/ultIntangible";
import { ULT_INTANGIBLE } from "@/lib/ultIntangible.data";
import { FLOOR_CAST } from "@/lib/floor.data";
import { LEDGE_CAST } from "@/lib/ledge.data";
import { TECH_CAST } from "@/lib/tech.data";

describe("Ultimate intangibility", () => {
  it("has every option of every trainer, inside its animation", () => {
    const sets = [[FLOOR_CAST, ["Stand", "GetupF", "GetupB", "GetupAttack", "RollF", "RollB", "Spot"]], [LEDGE_CAST, ["Climb", "Roll", "Attack", "Jump"]], [TECH_CAST, ["Tech", "TechF", "TechB"]]] as const;
    for (const [cast, states] of sets)
      for (const [who, c] of Object.entries(cast))
        for (const s of states) {
          const w = ULT_INTANGIBLE[who][s];
          expect(w, `${who} ${s}`).toBeDefined();
          expect(w[0]).toBeGreaterThanOrEqual(1);
          expect(w[1]).toBeGreaterThan(w[0]);
          // The ledge jump can stay intangible past its own animation, into the jump that follows: Pichu's is
          // frames 1-15 of a 13-frame animation (his motion_list.bin), so allow a few frames there.
          expect(w[1]).toBeLessThanOrEqual((c.frames as Record<string, number>)[s] + (s === "Jump" ? 4 : 0));
        }
  });
  it("reads the game's frames", () => {
    expect(ULT_INTANGIBLE.fox.Attack).toEqual([1, 21]); // Fox's ledge attack, as Ultimate Hitboxes has it
    expect(ULT_INTANGIBLE.mario.Spot).toEqual([3, 17]);
    expect(intangibleAt("fox", "Spot", 2)).toBe(false);
    expect(intangibleAt("fox", "Spot", 3)).toBe(true);
    expect(intangibleAt("fox", "Spot", 15)).toBe(false);
    expect(intangibleAt("fox", "Lie", 5)).toBe(false);
  });
  it("blinks", () => {
    expect(intangibleTint("fox", "Tech", 2)?.[3]).not.toBe(intangibleTint("fox", "Tech", 4)?.[3]);
    expect(intangibleTint("fox", "Tech", 25)).toBeNull();
  });
});

describe("partsAt (round 1399)", () => {
  it("names the intangible parts on a frame of a smash attack", async () => {
    const { partsAt } = await import("@/lib/ultIntangible");
    expect(partsAt("donkey-kong", "Fsmash", 22)).toEqual({ parts: ["arms", "head"], from: 20, to: 26 });
    expect(partsAt("fox", "Dsmash", 6).parts).toEqual(["legs"]);
    expect(partsAt("fox", "Dsmash", 8).parts).toEqual([]);
    expect(partsAt("pikachu", "Usmash", 10).parts).toEqual([]);
  });
});

describe("Ice Climbers' Nana (round 1505)", () => {
  it("flashes on her own frames, 6 after Popo's (the game's nana_delay)", () => {
    const [first, last] = ULT_INTANGIBLE["ice-climbers"].Tech;
    expect(partnerTint("ice-climbers", "Tech", first)).toBeNull();
    expect(partnerTint("ice-climbers", "Tech", first + 6)).not.toBeNull();
    expect(partnerTint("ice-climbers", "Tech", last + 6)).not.toBeNull();
    expect(partnerTint("ice-climbers", "Tech", last + 7)).toBeNull();
  });
  it("is the fighter's own tint for anyone without a partner", () => {
    for (const f of [1, 5, 20, 30]) expect(partnerTint("mario", "Tech", f)).toEqual(intangibleTint("mario", "Tech", f));
  });
});
