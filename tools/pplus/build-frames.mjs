// Makes src/lib/pplusMoves.data.ts: Project+'s move frames for the Arcade's frame quizzes (round 1193, Matthew:
// "Yes, frame quiz").
//
//   node tools/pplus/build-frames.mjs <path to sd.raw>
//
// The source is Matthew's own copy of Project+ 3.2.1 (see build-kill.mjs). Read where it is; only numbers come out.
//
// How a move's frames are worked out from its script, and how each rule was checked. Project+ keeps Melee's frames
// for the characters both games have, so Smashy's Melee data (read from the Melee disc) is the check:
// - A script is a list of 8-byte commands. "Wait N more frames" (00 01) and "wait until frame N has passed" (00 02)
//   move the clock; a hitbox made after "until frame 3" is out on frame 4 (Fox's neutral air: 4 to 31, Melee's).
// - Hitboxes are 06 00 / 06 15 (the first number holds the hitbox's own number in its lowest byte, the second is the
//   damage); 06 03 removes one, 06 04 removes all. A grab's are 06 0A, removed by 06 0D (Marth's grab: 7-8, busy 30,
//   Melee's).
// - "Allow interrupt" (64 00) is where the fighter can act again, so the frames before it are `total`. Without
//   one, it is the animation's frame count less one (Fox's down air has 50 frames and is busy 49, Melee's).
// - Loops (00 04 count ... 00 05) repeat their body: Fox's down air hits on 5-6, 8-9 ... 23-24, Melee's.
// - The frame speed command (04 07) speeds the animation AND the script's clock: at speed 1.143 "until frame 8" has
//   passed after 7 real frames (Fox's up air: 8-9 and 11-14, busy 35, all Melee's; Sheik's and Jigglypuff's too).
// - A smash attack first plays its start animation (AttackS4Start and so on), whose frames (less one) are added:
//   Fox's forward smash script says 9, the start has 4 frames, and it hits on 12, Melee's.
// - Subroutines (00 07) are followed and come back (00 08); a goto (00 09) is followed and doesn't. A call to one of
//   the routines all fighters share (it isn't in the fighter's file; every grab makes one) is passed over, which
//   takes it that the routine doesn't wait: with that, grabs come out as Melee's.
// - "If" blocks (00 0A ... 00 0E else ... 00 0F) depend on things only the game knows while playing, so a script is
//   walked twice, once taking every "if" and once every "else". A move is kept only when both give the same frames.
//
// A second check: rukaidata.com (frame data worked out from the same files by other people's code) lists the same
// script frames for ten moves looked up there, among them ones that differ from Melee: Pikachu's forward smash (2-9
// before its start animation), Ganondorf's down tilt (9-11) and Jigglypuff's (7-9), both with speed changes, Luigi's
// dash attack (4, 10 ... 48-50), Captain Falcon's down smash (8-11, 18-20) and Marth's dash grab (9-10).
//
// Left out, on purpose: a move whose two walks differ, whose wait or damage is a variable, whose script uses a
// command about the flow that isn't listed above, that makes no hitbox of its own (a thrown or fired thing), or
// whose last hitbox is never removed and has no known end.
//
// Dash grabs were left out at first and are in since round 1198 (Matthew: "Dash grabs for p+"). Read the same way as
// every other move, many come out a frame earlier than Melee's and end a frame earlier (Fox: 11-12 of 39 here, 12-13
// of 40 in Smashy's Melee data), and nothing here can tell whether that is Project+'s change or a frame of the dash
// this doesn't see. rukaidata.com lists the same frames as read here for the four looked up: Marth 9-10, Fox 11-12,
// Sheik 8-9, Captain Falcon 11-12. So they are in as the scripts read, and the quiz's note says so.
import fs from "node:fs";
import { openCard } from "./fat.mjs";
import { animLengths, FIGHTERS, openMoveset } from "./fighter.mjs";
import { MOVES, readMove } from "./script.mjs";

const cardPath = process.argv[2];
if (!cardPath) throw new Error("Usage: node tools/pplus/build-frames.mjs <path to sd.raw>");
const card = openCard(cardPath);

const skipped = {};
const moves = {}; let count = 0;
for (const [key, folder] of Object.entries(FIGHTERS)) {
  const ms = openMoveset(card, folder), lengths = animLengths(card, folder);
  moves[key] = {};
  for (const [move, subs] of Object.entries(MOVES)) { const m = readMove(ms, lengths, subs); if (typeof m === "string") skipped[m] = (skipped[m] ?? 0) + 1; else { moves[key][move] = [m.total, m.hits]; count++; } }
}

fs.writeFileSync(
  "src/lib/pplusMoves.data.ts",
  `// MADE BY tools/pplus/build-frames.mjs: don't edit by hand. Project+'s move frames for the Arcade's frame quizzes,
// read from Matthew's copy of Project+ 3.2.1 (each fighter's move scripts and animation lengths on its SD card image;
// see the tool for the rules and how each was checked against Melee). Each move is [total, hits]: \`total\` the frames
// it keeps the fighter busy (in the air: without landing); \`hits\` each separate hit [first frame, last frame,
// damage]. Smash attacks uncharged; grabs have damage 0. A move the tool couldn't read for certain isn't here.
import type { MoveHit, MoveKey } from "./meleeMoves.data";

export type PplusPackedMove = [total: number, hits: MoveHit[]];

export const PPLUS_FRAME_MOVES: Record<string, Partial<Record<MoveKey, PplusPackedMove>>> = {
${Object.entries(moves).map(([k, m]) => `  ${JSON.stringify(k)}: {\n${Object.entries(m).map(([mk, v]) => `    ${mk}: ${JSON.stringify(v)},`).join("\n")}\n  },`).join("\n")}
};
`,
);
console.log(Object.keys(moves).length, "fighters,", count, "moves; left out:", JSON.stringify(skipped));
