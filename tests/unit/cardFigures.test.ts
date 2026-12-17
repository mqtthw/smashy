// The Arcade cards' small fighter files (round 1567, src/lib/cardFigures.ts): each `<who>.cards.json` must be exactly
// the full file cut down to the states the cards play, so a repainted fighter or a card that plays something new fails
// here until the files are made again:
//   UPDATE_CARD_FIGURES=1 npx vitest run tests/unit/cardFigures.test.ts
//   UPDATE_SHEET_HASHES=1 npx vitest run tests/unit/sheetHashes.test.ts   (their fingerprints)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CARD_STATES as di } from "@/components/arcade/DiArt";
import { CARD_STATES as kill } from "@/components/arcade/KillArt";
import { CARD_STATES as tech } from "@/components/arcade/TechChaseArt";
import { cardSubset, cardsFile } from "@/lib/cardFigures";

const ROOT = "public/outlines/melee/";
const needs = new Map<string, Set<string>>();
for (const f of [...di(), ...kill(), ...tech()]) {
  const dir = f.set === "kill" ? "kill/" : "";
  const key = `${dir}${f.who}`;
  needs.set(key, new Set([...(needs.get(key) ?? []), ...f.states]));
}

describe("the cards' small fighter files (round 1567)", () => {
  it("every card says what it plays", () => {
    expect(di().length).toBe(2);
    expect(kill().length).toBe(2);
    expect(tech().length).toBe(2);
  });
  it.each([...needs.keys()])("%s", (key) => {
    const source = `${ROOT}${key}.json`;
    if (!existsSync(source)) return; // the public copy has none of the files
    const dir = key.includes("/") ? key.slice(0, key.lastIndexOf("/") + 1) : "";
    const who = key.slice(dir.length);
    const out = `${ROOT}${dir}${cardsFile(who)}.json`;
    const full = JSON.parse(readFileSync(source, "utf8"));
    const states = [...needs.get(key)!].sort();
    for (const s of states) expect(full.states[s], `${key} has no state ${s}`).toBeTruthy();
    const text = JSON.stringify(cardSubset(full, states));
    if (process.env.UPDATE_CARD_FIGURES) return writeFileSync(out, text);
    expect(existsSync(out) && readFileSync(out, "utf8") === text, `${out} is out of date; run UPDATE_CARD_FIGURES=1 npx vitest run tests/unit/cardFigures.test.ts`).toBe(true);
  });
});
