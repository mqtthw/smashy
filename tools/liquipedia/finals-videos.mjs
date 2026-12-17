// Majors' grand finals on YouTube, for the daily games' clip after the answer (Matthew: "The sets that are on youtube
// are the most important archive of smash sets"; he chose reading Liquipedia for the links).
//
// tools/liquipedia/finals-videos.txt is the checked list, one major a line, tab-separated:
//   game, major slug, YouTube id (with "@seconds" where the link starts partway in), how many videos the grand finals
//   was split into on Liquipedia (the id is the last of them), and the Liquipedia page it was read from.
// This writes src/lib/finalsVideos.data.ts from it:  node tools/liquipedia/finals-videos.mjs
//
// How the list was made (by hand in Chrome, a page every few seconds, as tools/liquipedia/read-bracket.js is used):
// 1. liquipedia.net/smash/Major_Tournaments/Melee and /Ultimate list every major's page and date; each was matched to
//    one of Smashy's majors by its date (within three days) and a shared word in the name.
// 2. On each page, every bracket match under a "Grand Final(s)" heading with a YouTube link was read: the two names
//    and the links, in order.
// 3. A line was kept only when the two names are the top two of the major's singles event in Smashy, and YouTube's
//    public oEmbed answer says the video is still there and may be embedded. Where the set has several videos, the
//    last one that isn't an interview or a recap is taken.
// To add a major: read its page the same way and add a line; then run this.
import { readFileSync, writeFileSync } from "node:fs";

const lines = readFileSync(new URL("./finals-videos.txt", import.meta.url), "utf8").split("\n").map((l) => l.trimEnd()).filter(Boolean);
const out = {};
for (const line of lines) {
  const [game, slug, video, parts, page] = line.split("\t");
  const [id, at] = video.split("@");
  if (!/^[\w-]{11}$/.test(id) || !game || !slug || !page) throw new Error(`bad line: ${line}`);
  const entry = { id };
  if (at) entry.at = Number(at);
  if (Number(parts) > 1) entry.parts = Number(parts);
  entry.page = page;
  (out[game] ??= {})[slug] = entry;
}
const body = `// Made by tools/liquipedia/finals-videos.mjs from tools/liquipedia/finals-videos.txt: each major's grand finals on
// YouTube, as linked from its Liquipedia page. Don't edit by hand: change the list and run the tool again.
// Read on the server only (the daily page passes the one video it needs to the browser).
export type FinalsVideoEntry = { id: string; at?: number; parts?: number; page: string };
export const FINALS_VIDEOS: Record<string, Record<string, FinalsVideoEntry>> = ${JSON.stringify(out, null, 1)};
`;
writeFileSync(new URL("../../src/lib/finalsVideos.data.ts", import.meta.url), body);
console.log(Object.entries(out).map(([g, m]) => `${g}: ${Object.keys(m).length}`).join(", "));
