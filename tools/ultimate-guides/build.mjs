// Ultimate guide videos on YouTube (round 1204, Matthew: "Do the same for Ultimate guide channels"), the way
// tools/thirdchair/build.mjs does Melee's: reads each video's title and, where the creator wrote them, its chapter
// list (names and times) from its YouTube description, and writes src/lib/ultimateGuides.data.ts. Every chapter
// becomes a name on the character's page and in search, linking to its moment in the video.
//
//   node tools/ultimate-guides/build.mjs
//
// Channels (each video's author is checked):
// - IzAwSmash, "Art of Smash Ultimate Characters" playlist: a guide per character, with chapters.
// - Choctopus, "Super Smash Bros. Ultimate Character Guides" playlist: "How To Play" guides; no chapters, so linked
//   as whole videos.
// - TravPlay, "How to Beat Every Character in SSBU" playlist: how to play against each character; no chapters.
// Videos and characters below were read from those playlists on 2026-12-04. Beefy Smash Doods (in the link
// directory) makes challenge videos, not guides, so it isn't here.
import fs from "node:fs";

const CHANNELS = {
  izaw: { name: "IzAwSmash", playlist: "PL4SzCzeORbSTuYK1TvMImpbj2_uBHOsRH", kind: "guide" },
  choctopus: { name: "Choctopus", playlist: "PLbdSQOvtjIjEZhUOb0D0zKCZJay0XFu1k", kind: "guide" },
  travplay: { name: "TravPlay", playlist: "PLlguqIn_UgrLvgqzn_w2yIoQR8Hs2HfMC", kind: "counter" },
};

// channel: [video id, Smashy Ultimate character keys the video is about]
const VIDEOS = {
  izaw: [
    ["c_p-aiD1gTw", "ike"], ["vKBM9B8CEBw", "mario"], ["VlKkv5HSYVA", "link"], ["WBTHnHqh3qk", "marth lucina"],
    ["zbel6sAHzDM", "yoshi"], ["rZjPU3FtRQU", "inkling"], ["Km7MSZU4gTg", "wolf"], ["FPYpz1haD44", "roy"],
    ["E7e7fYu2pdM", "luigi"], ["YDYO5vVrsk8", "toon-link"], ["8TEYez3_OFk", "pikachu"], ["AS9niTSzi6g", "piranha-plant"],
    ["fn0v1UUpI18", "chrom"], ["WSep92_Z4CU", "young-link"], ["dc3w_8r0seI", "cloud"], ["xzE8m7gAs7E", "captain-falcon"],
    ["xVbrtGvncd8", "fox"], ["Ilb1Q_Cso8E", "zelda"], ["YsLJssA01b4", "falco"], ["DXUnfL77wng", "mii-brawler"],
    ["6w7N3Pn8wNU", "palutena"], ["nW9AedeMeFw", "samus"], ["xs9dqqKJXio", "zero-suit-samus"], ["_9LR4LzdAgE", "greninja"],
    ["mIsgi9uRa0Q", "pokemon-trainer"], ["ohYVPYbXP2E", "pokemon-trainer"], ["mBSV7pragNc", "pokemon-trainer"],
    ["PzThnJQ_QsU", "pokemon-trainer"], ["M172F_U6DQk", "corrin"], ["ZLNX2uLYX7M", "kirby"], ["P3LQJzwnf_c", "ryu"],
    ["F6m-jOY6nOw", "ken"], ["8msImwrdEnU", "incineroar"], ["81H83GAmi70", "meta-knight"], ["J7whNfvG5QE", "bowser"],
    ["Rl2UEKlIQ2k", "donkey-kong"], ["q3_w0_7mLCw", "king-k-rool"], ["eL0knWidMgs", "hero"], ["MabiWH7VHuQ", "dr-mario"],
    ["yv2IqXu8fdI", "duck-hunt"], ["vPn1AcdmCJg", "rob"], ["KKdpNmT4v40", "mr-game-and-watch"], ["MOSi3kG6H60", "snake"],
    ["xrrfB-Sh9Y8", "sonic"], ["KHEm8OgGqX0", "mega-man"],
  ],
  choctopus: [
    ["vObgKXNCrU8", "samus dark-samus"], ["3NATzGs1jxw", "mewtwo"], ["hLPTy_tasVg", "shulk"], ["fzMIimzbuXo", "corrin"],
    ["OrCPmU0Toh8", "cloud"], ["cWDkBwv13Mg", "incineroar"], ["ppnu07cayYA", "captain-falcon"], ["HIg8D6WsQ1E", "duck-hunt"],
    ["iZKXIMj8sW8", "wolf"], ["asFawCI6oi8", "rob"], ["rwQHGyZMXwY", "ridley"], ["G6mImBgLhg0", "bayonetta"],
    ["36UsOjOdR8k", "little-mac"], ["G038tUMIMeI", "joker"], ["VrIVcfVMy_M", "greninja"], ["akIvi8_G3fM", "sonic"],
    ["kStNleWxnxw", "snake"], ["TKdqJoaIBBM", "pac-man"], ["IzLLdq_5q9U", "mega-man"], ["3IPZGvieP7w", "link"],
    ["2tIpQCpwWmU", "luigi"], ["1TekTES3m6U", "donkey-kong"], ["8XBD4ry3SnI", "ganondorf"], ["0G5Q92NL5MQ", "bowser"],
    ["vZn8vAy0wMI", "piranha-plant"], ["uz-xXmOQoTk", "king-dedede"], ["0ZfO83n4IVo", "ness"], ["VH9I996e8A4", "lucas"],
    ["VdbqT0UHCeU", "pokemon-trainer"], ["g_OC8bOxw14", "mr-game-and-watch"], ["MSXG2QfCBqM", "king-k-rool"],
    ["i2wx5l1P7M4", "inkling"],
  ],
  travplay: [
    ["rf_OLKaxrQw", "ness"], ["dSIjrT_24WM", "ness"], ["ZAZBf_f5hi4", "little-mac"], ["nke5NPYfS58", "pyra-and-mythra"],
    ["IeTs9en0YU4", "pyra-and-mythra"], ["zAyYPBDoCQ8", "link young-link toon-link"], ["w9_Bfolhm8c", "incineroar"],
    ["CZZVL7i_2ao", "steve"], ["yezmUXXKsQA", "steve"], ["921C9MgQ2zw", "steve"], ["NzV8rLbSPVc", "zelda"],
    ["QAjbCNXcZkM", "bayonetta"], ["JrFkn5GnRtM", "terry"], ["1g9c818wSHQ", "kirby"], ["Q-9_l-1ZVTY", "sonic"],
    ["SLvK9eo1zUY", "sonic"], ["UpzKEq3v6_M", "sephiroth"], ["x88Fn6h8sXY", "samus dark-samus"], ["y4vtXM2vzug", "donkey-kong"],
    ["K6hkoBu6A9k", "ganondorf"], ["1SXDFvyJjCs", "king-dedede"], ["YilydKi64IM", "cloud"], ["WncSgXJGf1Q", "pikachu"],
    ["DMjyYviwRXE", "pikachu"], ["-2p1k1WEgAc", "rob"], ["_UgVrXWL08I", "mr-game-and-watch"], ["gaDUbVYJIFA", "bowser"],
    ["AsQhvkBM6bY", "captain-falcon"], ["ZGEXsiYu7ek", "mario dr-mario"], ["Uxhao_vbGTU", "min-min"],
    ["dxrgVkyU0JI", "king-k-rool"], ["GI-OnFr27hE", "zero-suit-samus"], ["bjTTdtQC2jc", "ryu ken"], ["T7_zyk_vtGI", "kazuya"],
    ["h5A1yO9j0Qk", "byleth"], ["ZDv-906WQNc", "banjo-and-kazooie"], ["mNKLFn9tveI", "piranha-plant"],
    ["gwbD7Ks2yj4", "palutena"], ["ZMPT1JGoGrs", "roy chrom"], ["ydLT7A5g-NI", "joker"], ["sOy8qxGAHgc", "lucas"],
    ["tpB0cBVWjFU", "luigi"], ["VcEOuqVmaUI", "mewtwo"], ["mR0dv-1EjMs", "isabelle"], ["xAF4jPJcFAg", "ike"],
    ["iC8GWRHsAj8", "sora"], ["1NwOHvD1d_k", "simon richter"], ["1-tr7QbQjCA", "pac-man"], ["Uyr8sAYVCIg", "jigglypuff"],
    ["gOTl4SKfDjY", "wolf"], ["7Gw4SARD6SY", "ridley"], ["N_aNEjDci5M", "greninja"], ["9WgTGrwB0EU", "marth lucina"],
    ["mTLolct5KSo", "pit dark-pit"], ["Jx3Z512mKYA", "falco"], ["27gLlbm3U-E", "hero"], ["DaHfP65MUZk", "mega-man"],
    ["zZh8kSCKRzY", "diddy-kong"], ["hhCzz_dltKw", "pokemon-trainer"], ["o-uJCD_LnJA", "inkling"], ["lbJKShLEua8", "meta-knight"],
    ["0WC4CUK8XFc", "fox"], ["SqKDVXvzN6I", "yoshi"], ["ZZ2V830NXIc", "corrin"], ["Uq2vUJ6vZew", "robin"],
    ["cytcgvfv0sU", "peach daisy"], ["PavVg8zy06A", "bowser-jr"], ["GiSoRFtau0o", "shulk"], ["t7Ycsc9LJGA", "wario"],
    ["rfVa4Tym4bE", "wii-fit-trainer"], ["Chklb3IJgyk", "villager"], ["Z-oDomb23HY", "olimar"], ["Rh-ueKwv_gE", "ice-climbers"],
    ["UXKWbuLzmm8", "rosalina-and-luma"], ["fzLFNRnvILU", "lucario"], ["Y_aqlIw2p8E", "sheik"], ["jLVhIRc7nJk", "duck-hunt"],
    ["cFENR9rX1ZU", "mii-brawler"], ["fA6CvEex4Oo", "pichu"], ["Ym4wP569ifk", "snake"], ["0qeEwJuhQ_g", "mii-swordfighter"],
    ["Lrkeya3kxg0", "mii-gunner"],
  ],
};
// IzAw's other character videos (Matthew, 2026-12-04: "Yes, add them"): short "in 8 minutes" guides, "How to"
// guides for the DLC fighters, tips and character tech, from the channel's video list. Combo videos, funny moments
// and rants are left out, and so is a Diddy Kong infinite that was patched away.
VIDEOS.izaw.push(
  ["zEQfBkfMYJY", "mario"], ["NpJ7DdBpfo8", "falco"], ["YuRDS6U-6h4", "palutena"], ["es3y9e5Ja-E", "ike"],
  ["ttO2pO1GtIg", "ike"], ["B2lhK-p9-Y8", "link"], ["lzjtMODOd2g", "link"], ["YA9SwIKnyl0", "link"], ["nmpLGNRTYm0", "link"],
  ["4bksLfc1q7M", "kirby"], ["Y2uVdqAVoUQ", "ice-climbers"], ["bS7DhurjqIE", "ice-climbers"], ["JL5qF6snEz8", "sora"],
  ["jjtPWkAGDmg", "sora"], ["ImwcN7oXoAs", "kazuya"], ["z-USn9YQg7E", "pyra-and-mythra"], ["dndykqb1xVA", "sephiroth"],
  ["wdYABozlCyc", "steve"], ["IxeattPscpI", "min-min"], ["x36t8ddVixI", "byleth"], ["px5dugK9Kc8", "terry"],
  ["CKQqsXOkAgU", "banjo-and-kazooie"], ["D3OXllMlJJw", "hero"], ["OcaLqUH3Nq4", "joker"],
);
// Game-wide lessons (Matthew: "Do the same for the Ultimate channels' general guide videos"): about the game as a
// whole, not one character, so they show in the Ultimate page's lessons section. Picked from each channel's video
// list on 2026-12-04; character videos, matches, reactions and other games left out.
const GENERAL = {
  izaw: [
    "ta3L35wsE6o", "UopyuXelF7k", "Fdf0P3UVh90", "TVtAwIpeQ7k", "DrBWKkO9OeU", "g17gk1_fA5o", // Art of Smash, parts 1-6
    "PAHTQ9T5ebY", "ffnbnq4pbQc", "Q1kH6SkgXSA", "8UVniPRRa98", "VCNqH7a3hfQ",
  ],
  choctopus: ["ifbo6HPilR4", "9voAeoZXWeA"],
  travplay: ["eNyi3jn23WE", "v-5Nn7Ku16A"],
};
for (const [channel, ids] of Object.entries(GENERAL)) for (const id of ids) VIDEOS[channel].push([id, ""]);
// Not about the game: the video's own housekeeping.
const SKIP = /^(start|intro|introduction|opening|int|outro|end|ending|end screen|credits|patreon|subscribe\b.*|sponsor\b.*)$/i;
const secs = (t) => t.split(":").reduce((a, b) => a * 60 + Number(b), 0);

const out = [];
for (const [channel, list] of Object.entries(VIDEOS)) {
  for (const [id, chars] of list) {
    const html = await (await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { "accept-language": "en" } })).text();
    const at = html.indexOf("ytInitialPlayerResponse = ");
    const player = JSON.parse(html.slice(at + 26, html.indexOf("};", at) + 1));
    const { title, shortDescription: desc, author } = player.videoDetails;
    if (author !== CHANNELS[channel].name) throw new Error(`${id}: by ${author}, not ${CHANNELS[channel].name}`);
    const items = [];
    // Two chapters run together on one line ("Mario1:22 Donkey Kong") are split apart first.
    for (const raw of desc.replace(/([^\s\d:])(\d{1,2}:\d\d)\s/g, "$1\n$2 ").split("\n")) {
      const line = raw.trim();
      if (/https?:|youtu|www\./.test(line)) continue;
      let m = line.match(/^\(?(\d+:\d\d(?::\d\d)?)\)?\s*[-–:]?\s+(.+)$/);
      let t, name;
      if (m && !/^\d+:\d\d:\s/.test(line)) [t, name] = [m[1], m[2]];
      else if ((m = line.match(/^(.+?)\s*[-–:]\s*\(?(\d+:\d\d(?::\d\d)?)\)?$/))) [t, name] = [m[2], m[1]];
      else continue;
      name = name.replace(/\s+/g, " ").trim();
      if (!name || SKIP.test(name)) continue;
      items.push([secs(t), name]);
    }
    // A chapter list runs in order; anything else that happened to have a time in it isn't one.
    const ordered = items.every(([s], i) => !i || s >= items[i - 1][0]);
    out.push({ id, title, channel: CHANNELS[channel].name, kind: chars ? CHANNELS[channel].kind : "guide", characters: chars ? chars.split(" ") : [], items: ordered ? items : [] });
    console.log(`${ordered ? items.length : "x" + items.length}\t${author}\t${title}`);
  }
}

const body = out
  .map((v) => `  { id: ${JSON.stringify(v.id)}, title: ${JSON.stringify(v.title)}, channel: ${JSON.stringify(v.channel)}, kind: "${v.kind}", characters: ${JSON.stringify(v.characters)}, items: [${v.items.length ? "\n" + v.items.map(([s, n]) => `    [${s}, ${JSON.stringify(n)}],`).join("\n") + "\n  " : ""}] },`)
  .join("\n");
fs.writeFileSync(
  "src/lib/ultimateGuides.data.ts",
  `// Generated by tools/ultimate-guides/build.mjs from the channels' YouTube video titles and descriptions (chapter
// names and times as the creators wrote them). Don't edit by hand; run the tool again.
/**
 * A guide channel video (Ultimate here, Melee in meleeGuides.data.ts). \`guide\`: how to play its \`characters\`; \`counter\`:
 * how to play against them. \`against\`: characters a \`guide\` is a matchup guide against (shown on their pages too).
 */
export type GuideVideo = { id: string; title: string; channel: string; kind: "guide" | "counter" | "players"; characters: string[]; against?: string[]; items: [number, string][] };
export type UltimateGuideVideo = GuideVideo;

export const ULTIMATE_GUIDE_PLAYLISTS: Record<string, string> = ${JSON.stringify(Object.fromEntries(Object.values(CHANNELS).map((c) => [c.name, c.playlist])))};

export const ULTIMATE_GUIDE_VIDEOS: UltimateGuideVideo[] = [
${body}
];
`,
);
console.log(`${out.reduce((n, v) => n + v.items.length, 0)} chapters in ${out.length} videos`);
