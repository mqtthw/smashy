// Lunar Melee's combos in Reels (round 1129, src/lib/lunarCombos.ts).
import { describe, expect, it } from "vitest";
import { COMBOS_PER_PLAYER, comboName, comboReelRow, comboSpan, lunarComboId, mixOrder, parseLunarCombos, pickCombos, readStoredCombo, sortCombos } from "@/lib/lunarCombos";

let n = 0;
const clip = (over: Record<string, unknown> = {}) => ({
  id: (++n).toString(16).padStart(24, "a"),
  replayId: "6ae9508edf87e1bf1c379cea",
  type: "combo",
  startFrame: 6380,
  endFrame: 7130,
  stageId: 3,
  startAt: "2026-11-03T00:53:07.141Z",
  attacker: { characterId: 20, connectCode: "POUN#899", displayName: "Ryan" },
  victim: { characterId: 2, connectCode: "CLRE#796", displayName: "Claire" },
  damage: 124.7,
  moves: 13,
  didKill: true,
  infinite: false,
  cpu: false,
  ...over,
});

describe("parseLunarCombos", () => {
  it("reads a combo, with Smashy's character keys and the stage's name", () => {
    const c = clip();
    const [got] = parseLunarCombos({ results: [c] });
    expect(got).toMatchObject({
      id: c.id,
      replayId: "6ae9508edf87e1bf1c379cea",
      startFrame: 6380,
      endFrame: 7130,
      stage: "Pokémon Stadium",
      attacker: { name: "Ryan", character: "falco", characterName: "Falco" },
      victim: { name: "Claire", character: "fox", characterName: "Fox" },
      damage: 124.7,
      hits: 13,
      killed: true,
      attackerCode: "POUN#899",
    });
  });

  it("leaves out infinites, CPU games, bad ids, odd frames and clips too long to show", () => {
    const bad = [clip({ infinite: true }), clip({ cpu: true }), clip({ replayId: "../x" }), clip({ endFrame: 100 }), clip({ startFrame: 0, endFrame: 5000 }), clip({ attacker: { characterId: 99 } }), clip({ type: "edgeguard" })];
    expect(parseLunarCombos({ results: bad })).toEqual([]);
  });

  it("hides a name that isn't fit to show (the character's name shows instead)", () => {
    const [got] = parseLunarCombos({ results: [clip({ attacker: { characterId: 20, displayName: "visit example.com" } })] });
    expect(got.attacker.name).toBeNull();
    expect(comboName("  Mango ")).toBe("Mango");
  });
});

describe("pickCombos", () => {
  it("keeps the biggest first and only a couple per player", () => {
    const list = parseLunarCombos({
      results: [clip({ damage: 80 }), clip({ damage: 120 }), clip({ damage: 100 }), clip({ damage: 90, attacker: { characterId: 9, connectCode: "OTHER#1" } })],
    });
    const picked = pickCombos(list);
    expect(picked.map((c) => c.damage)).toEqual([120, 100, 90]);
    expect(picked.filter((c) => c.attacker.character === "falco")).toHaveLength(COMBOS_PER_PLAYER);
    expect(picked[0]).not.toHaveProperty("attackerCode");
  });
});

describe("comboSpan", () => {
  it("cuts from a little before to a little after, as indexes into the replay", () => {
    // A replay's first frame is -123: frame 6380 is index 6503.
    expect(comboSpan({ startFrame: 6380, endFrame: 7130 }, -123, 8293)).toEqual({ from: 6503 - 45, to: 7253 + 75 });
    expect(comboSpan({ startFrame: -120, endFrame: 8160 }, -123, 8293)).toEqual({ from: 0, to: 8292 });
  });
});

describe("mixOrder", () => {
  it("puts a combo after every few clips, never first, only as many as there are", () => {
    expect(mixOrder(9, 5, 4)).toEqual([0, 1, 2, 3, { combo: 0 }, 4, 5, 6, 7, { combo: 1 }, 8]);
    expect(mixOrder(8, 0, 4)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // No more clips coming: the rest follow the last one (all of them, when there are no clips at all).
    expect(mixOrder(2, 2, 4, true)).toEqual([0, 1, { combo: 0 }, { combo: 1 }]);
    expect(mixOrder(0, 1, 4, true)).toEqual([{ combo: 0 }]);
  });

  it("gives combos their own feed ids", () => {
    expect(lunarComboId({ id: "abc" })).toBe("lunar-abc");
  });
});

describe("sortCombos: each combo saved once", () => {
  const combo = (over: Record<string, unknown> = {}) => pickCombos(parseLunarCombos({ results: [clip(over)] }))[0];
  const row = (c: ReturnType<typeof combo>, over = {}) => ({ clip_id: lunarComboId(c), hidden: false, like_count: 0, lunar: c, ...over });

  it("knows a combo Lunar sent again under a new id, and saves only new ones", () => {
    const [first, again, other] = [combo(), combo(), combo({ startFrame: 100, endFrame: 400 })];
    expect(again.id).not.toBe(first.id);
    expect(sortCombos([row(first)], [again, other])).toEqual({ fresh: [other], repeats: [] });
    expect(sortCombos([], [first, again]).fresh).toEqual([first]);
  });

  it("hides the extra copies: the oldest stays, or the one with likes", () => {
    const [a, b, c] = [combo(), combo(), combo()];
    expect(sortCombos([row(a), row(b), row(c)], []).repeats).toEqual([lunarComboId(b), lunarComboId(c)]);
    expect(sortCombos([row(a), row(b, { like_count: 2 }), row(c, { hidden: true })], []).repeats).toEqual([lunarComboId(a)]);
  });

  it("doesn't bring back a combo an admin hid", () => {
    const [a, b, c] = [combo(), combo(), combo()];
    expect(sortCombos([row(a, { hidden: true }), row(b)], [c])).toEqual({ fresh: [], repeats: [lunarComboId(b)] });
  });
});

describe("combos saved as reels (round 1152)", () => {
  it("makes a reels row: Lunar's platform and channel, the feed id, the length with the lead-in, the combo kept", () => {
    const [combo] = pickCombos(parseLunarCombos({ results: [clip()] }));
    const row = comboReelRow(combo);
    expect(row).toMatchObject({ clip_id: lunarComboId(combo), platform: "lunar", channel_login: "lunarmelee", game: "melee", view_count: 0, created_at: "2026-11-03T00:53:07.141Z", lunar: combo });
    expect(row.title).toBe("Ryan: a 125% kill combo on Claire");
    expect(row.duration).toBe(Math.round(((7130 - 6380 + 45 + 75) / 60) * 10) / 10);
  });

  it("reads a saved combo back, and nothing from a broken one", () => {
    const [combo] = pickCombos(parseLunarCombos({ results: [clip()] }));
    expect(readStoredCombo(JSON.parse(JSON.stringify(combo)))).toEqual(combo);
    expect(readStoredCombo({ ...combo, replayId: "../x" })).toBeNull();
    expect(readStoredCombo({ ...combo, endFrame: combo.startFrame })).toBeNull();
    expect(readStoredCombo(null)).toBeNull();
  });
});
