// Does it kill?'s painted fighters for Ultimate (round 1401), from Ultimate's own files via frames.py (set=kill):
//   node tools/ultimate-files/build-kill.mjs <work folder>/kill <game fighter name>...
// Traces each posed frame into an outline (trace.mjs, as the Ultimate trainers) and writes
// public/outlines/ultimate/kill/<fighter>.json (kept out of the public copy with the rest of public/outlines): one
// frame each of standing (Wait), being launched (Fly) and each kill move on the frame its hit comes out
// (kill-frames.py). Afterwards paint.mjs adds the painted look. src/lib/ultKill.data.ts lists which fighters have one.
import fs from "node:fs";
import { STORE, traceFighter } from "./trace.mjs";

const [work, ...games] = process.argv.slice(2);
const CAST = JSON.parse(fs.readFileSync(new URL("./kill-cast.json", import.meta.url), "utf8"));
const outDir = "public/outlines/ultimate/kill";
fs.mkdirSync(outDir, { recursive: true });
for (const game of games) {
  const who = CAST[game] ?? game;
  const { states, lines } = traceFighter(work, game);
  fs.writeFileSync(`${outDir}/${who}.json`, JSON.stringify({ v: 1, unit: STORE, states, lines }));
  console.log(who, Object.keys(states).length, "poses");
}
const have = fs.readdirSync(outDir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
fs.writeFileSync(
  "src/lib/ultKill.data.ts",
  `// MADE BY tools/ultimate-files/build-kill.mjs: don't edit by hand. The Ultimate fighters Does it kill? can draw from
// the game's own files (round 1401): public/outlines/ultimate/kill/<fighter>.json, one frame each of standing, being
// launched and each kill move on its hitting frame.
export const ULT_KILL_DRAWN: readonly string[] = ${JSON.stringify(have)};
`,
);
