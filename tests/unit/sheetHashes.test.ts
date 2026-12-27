// The characters' sprite sheets are kept by browsers for good (round 1143, next.config.ts): their addresses carry a
// fingerprint of the picture (`fox.sprites-0.webp?h=…`), so a repainted sheet must come with a new one, or players keep
// drawing frames from the old picture. tools/melee-disc/paint.mjs writes them; this checks every outlines file's
// fingerprints still match the pictures next to it. After repainting by other means:
//   UPDATE_SHEET_HASHES=1 npx vitest run tests/unit/sheetHashes.test.ts
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Ultimate's played effects (round 1416, tools/ultimate-files/sparks.py) too, and moves' own (round 1423, movefx.py).
const DIRS = ["public/outlines/melee", "public/outlines/melee/kill", "public/outlines/melee/moves", "public/outlines/melee/hop", "public/outlines/melee/timing", "public/outlines/ultimate/fx", "public/outlines/ultimate/fx/moves"];

const files = DIRS.filter((d) => existsSync(d)).flatMap((d) =>
  readdirSync(d)
    .filter((f) => f.endsWith(".json"))
    .map((f) => `${d}/${f}`),
);

const fingerprint = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 10);

describe("sprite sheet fingerprints (round 1143)", () => {
  it.each(files.length ? files : ["(no outlines in this copy)"])("%s", (file) => {
    if (!existsSync(file)) return;
    const text = readFileSync(file, "utf8");
    const sheets: string[] = JSON.parse(text).sprites?.sheets ?? [];
    const dir = file.slice(0, file.lastIndexOf("/") + 1);
    const want = sheets.map((s) => {
      const name = s.split("?")[0];
      return `${name}?h=${fingerprint(dir + name)}`;
    });
    if (process.env.UPDATE_SHEET_HASHES && want.some((w, i) => w !== sheets[i])) {
      let out = text;
      sheets.forEach((s, i) => (out = out.replace(JSON.stringify(s), JSON.stringify(want[i]))));
      writeFileSync(file, out);
      return;
    }
    expect(sheets).toEqual(want);
  });
});

// Stage pictures named by full address (round 1145): the stages' art (lib/stageArt.data.ts) and the live stages'
// textures (public/outlines/melee/stages/live/*.json), kept for good the same way.
const LIVE = "public/outlines/melee/stages/live";
const named = ["src/lib/stageArt.data.ts", ...(existsSync(LIVE) ? readdirSync(LIVE).filter((f) => f.endsWith(".json")).map((f) => `${LIVE}/${f}`) : [])];
const ADDRESS = /"(\/outlines\/[^"?]+\.(?:webp|png|jpg))(?:\?h=[0-9a-f]+)?"/g;

describe("stage picture fingerprints (round 1145)", () => {
  it.each(named)("%s", (file) => {
    if (!existsSync(file)) return;
    const text = readFileSync(file, "utf8");
    const want = text.replace(ADDRESS, (all, url: string) => {
      const disk = `public${url}`;
      if (!existsSync(disk)) return all; // the public copy has no pictures: nothing to fingerprint
      return `"${url}?h=${fingerprint(disk)}"`;
    });
    if (want === text) return;
    if (process.env.UPDATE_SHEET_HASHES) return writeFileSync(file, want);
    expect.fail(`${file}: a picture changed; run UPDATE_SHEET_HASHES=1 npx vitest run tests/unit/sheetHashes.test.ts`);
  });
});

// The games' data files (round 1146, lib/gameFiles.ts): their fingerprints, kept in lib/gameFiles.data.ts. Last, as the
// outlines and live stage files above change when their pictures' fingerprints do.
const ROOT = "public/outlines/melee/";
const DATA = "src/lib/gameFiles.data.ts";
const pick = (dir: string, ends: string[]) => (existsSync(ROOT + dir) ? readdirSync(ROOT + dir).filter((f) => ends.some((e) => f.endsWith(e))).map((f) => (dir ? `${dir}/${f}` : f)) : []);

describe("game data file fingerprints (round 1146)", () => {
  it("lib/gameFiles.data.ts", () => {
    if (!existsSync(ROOT)) return; // the public copy has none of the files
    const paths = [...pick("", [".json"]), ...pick("kill", [".json"]), ...pick("moves", [".json"]), ...pick("hop", [".json"]), ...pick("timing", [".json"]), ...pick("css", [".png"]), ...pick("hud", [".png"]), ...pick("stages/live", [".json", ".bin"])].sort();
    // Project+'s move pictures (round 1194) sit beside Melee's folder, under "pplus/".
    const PPLUS = "public/outlines/pplus/moves";
    const pplus = existsSync(PPLUS) ? readdirSync(PPLUS).filter((f) => f.endsWith(".json")).map((f) => `pplus/moves/${f}`).sort() : [];
    // Ultimate's (round 1381, the parry trainer's fighters; round 1385, the tech trainers'; round 1386, the ledge trainer's; round 1387, the getup and dodge trainers') likewise, under "ultimate/".
    for (const set of ["parry", "tech", "ledge", "floor", "di", "kill", "fx", "fx/moves"]) {
      const ULT = `public/outlines/ultimate/${set}`;
      pplus.push(...(existsSync(ULT) ? readdirSync(ULT).filter((f) => f.endsWith(".json")).map((f) => `ultimate/${set}/${f}`).sort() : []));
    }
    // Each fighter standing (round 1553, build-poses.py): Guess the player's clue.
    const POSES = "public/outlines/ultimate/poses";
    pplus.push(...(existsSync(POSES) ? readdirSync(POSES).filter((f) => f.endsWith(".webp")).map((f) => `ultimate/poses/${f}`).sort() : []));
    const table = Object.fromEntries([...paths.map((p) => [p, fingerprint(ROOT + p)]), ...pplus.map((p) => [p, fingerprint(`public/outlines/${p}`)])]);
    const text = `// Made by tests/unit/sheetHashes.test.ts (UPDATE_SHEET_HASHES=1): each game data file's fingerprint (lib/gameFiles.ts).\nexport const GAME_FILE_HASH: Record<string, string> = ${JSON.stringify(table, null, 2)};\n`;
    if (process.env.UPDATE_SHEET_HASHES && readFileSync(DATA, "utf8") !== text) return writeFileSync(DATA, text);
    expect(readFileSync(DATA, "utf8"), "a game file changed; run UPDATE_SHEET_HASHES=1 npx vitest run tests/unit/sheetHashes.test.ts").toBe(text);
  });
});

describe("hasGameFile (round 1161)", () => {
  it("knows which characters have files, so a missing one isn't asked for", async () => {
    const { hasGameFile } = await import("@/lib/gameFiles");
    if (!existsSync(ROOT)) return;
    expect(hasGameFile("fox.json")).toBe(true);
    expect(hasGameFile("kill/pikachu.json")).toBe(true);
    expect(hasGameFile("pikachu.json")).toBe(false);
    if (existsSync("public/outlines/pplus/moves")) expect(hasGameFile("pplus/moves/fox.json")).toBe(true);
    if (existsSync("public/outlines/ultimate/parry")) expect(hasGameFile("ultimate/parry/mario.json")).toBe(true);
    if (existsSync("public/outlines/ultimate/tech")) expect(hasGameFile("ultimate/tech/wolf.json")).toBe(true);
  });
});
