// Melee guide channel videos on YouTube (Matthew: "Do the same for the melee guide channels", after the Ultimate
// guide channels in tools/ultimate-guides/build.mjs). Third Chair's Melee guides (tools/thirdchair) have no spoken
// words, so this adds a channel that talks through its guides: SSBM Tutorials (SSBM-T). Reads each video's title and,
// where the creator wrote one, its chapter list from its YouTube description, and writes src/lib/meleeGuides.data.ts.
//
//   node tools/melee-guides/build.mjs
//
// Videos were picked by hand from the channel's video list and playlists on 2026-12-04: only videos about playing a
// particular character or playing against one, then (round 1231) the game-wide lessons, which name no character
// and show on the Melee page. Left out: April Fools videos, tier lists, interviews, trailers and quizzes. Each
// video's author is checked.
import fs from "node:fs";

const CHANNEL = "SSBM Tutorials";
const PLAYLIST = "PLoU3TQBakHOr3-0XjmAWLNfVTLDIF7U55"; // "How to BEAT _____", the channel's character series

// [video id, kind, Smashy Melee character keys it's about, keys it's about playing against (optional)]
// kind "guide": how to play the characters; "counter": how to play against them.
const VIDEOS = [
  // Fox
  ["7GZ9rE9F7ZA", "guide", "fox"], ["kXpQ9-TRop4", "guide", "fox"], ["7euwVDL_In4", "guide", "fox"],
  ["S5WLjB8qOTE", "guide", "fox"], ["aeCH3GTPHeU", "guide", "fox"], ["aCy8u-tALoU", "guide", "fox"],
  ["YNLlAGhulRA", "guide", "fox"], ["Cgm4r7qVY0M", "guide", "fox"], ["mM_SnqTWHsI", "guide", "falco"],
  ["DaA-NkpALFo", "guide", "fox falco"], ["qgWrwTgjaes", "guide", "fox falco"],
  ["ojnkaPiyfRg", "guide", "fox"], ["HXareJ8sQBs", "guide", "fox"], ["OvoZzOP1a4c", "guide", "fox"],
  ["UB0-brfjij0", "guide", "fox"], ["QWL6stP5Xtw", "guide", "fox"], ["6LVg4Ba2y8Q", "guide", "fox"],
  ["B1nJIr2fFPw", "guide", "fox"], ["r3T1Cck6vhg", "guide", "fox", "captain-falcon"],
  ["5ayp3eFIT28", "counter", "fox"], ["ZkmWi1wt1r8", "guide", "sheik", "fox"], ["jBtgm8i5ZPc", "counter", "fox"],
  ["P2-YDUhjQqQ", "counter", "fox"], ["zf3r_hQlCZU", "counter", "fox falco"],
  // Falco
  ["wpxR9WSUvwg", "guide", "falco"], ["15myVh03yos", "guide", "falco"], ["GRkQwrpBQZw", "guide", "falco"],
  ["zE92BbjEnSQ", "guide", "falco"], ["WwZiy6OTAsA", "guide", "falco"], ["RkUfAtXnNAU", "guide", "falco"],
  ["Rqw5wRh2E88", "guide", "falco"], ["yLa6jCtQrVQ", "guide", "falco"], ["FF_YhidQ_NE", "guide", "falco"],
  ["QWHjjztkAQ0", "guide", "falco"], ["xV-_DkpWu_s", "guide", "falco"], ["rXftRoAWTGs", "guide", "falco"],
  ["VId80hN2dG8", "guide", "falco"], ["bPnrEd1z2XQ", "guide", "falco"], ["VqEgr8NyeSU", "guide", "falco", "marth"],
  ["n9_mG3hCqvo", "counter", "falco"], ["HGtPF_13AaA", "counter", "falco"], ["u5WtxhE16sc", "counter", "falco"],
  ["VD4nDvvdCWc", "counter", "falco"],
  // Marth
  ["IiVzSzuuv88", "guide", "marth"], ["NB29clCzTcM", "guide", "marth"], ["vkI8krzFrro", "guide", "marth"],
  ["8LoaduZZTA8", "guide", "marth"], ["z4CBle2C3Qs", "guide", "marth"], ["HSEcRDiOSqk", "guide", "marth"],
  ["WVNWvZDZOPk", "guide", "marth"], ["mFYJM6eQjQw", "guide", "marth"], ["PzlL3ixEfPc", "guide", "marth"],
  ["KT71efc01P0", "guide", "marth"], ["VXJd6Qu2B-0", "guide", "marth", "sheik"],
  ["Z-Btw2WMleg", "counter", "marth"], ["y0NRJbaVRkE", "counter", "marth"], ["vDSYxMRuqOQ", "counter", "marth"],
  ["ZwfOAlS3Au0", "counter", "marth"], ["sw3QDi1_ehI", "guide", "fox falco", "marth"], ["_zVGo3fMbhg", "guide", "marth"],
  ["XmlM3qkdva4", "counter", "marth"],
  // Sheik
  ["-2GI-sN1sAw", "guide", "sheik"], ["0alnT4DiOco", "guide", "sheik"], ["bq3UuQONpDg", "guide", "sheik"],
  ["mgQ7AI9NsAs", "guide", "sheik"], ["YFeGgV0sEIk", "guide", "sheik", "marth"], ["K3DI4Zl6b1E", "guide", "sheik"],
  ["01GZwcJfI_o", "guide", "sheik"], ["o7l1IWUPznM", "guide", "sheik", "fox falco captain-falcon"], ["GobMNLBSMR4", "guide", "sheik"],
  ["kD_V3MLJCE0", "guide", "sheik"], ["_4hBpDYLvK8", "guide", "sheik"], ["hQbvXBaC_Qk", "guide", "sheik"],
  ["YvI-gL8U3vc", "guide", "sheik"], ["nyiuXyb4Dkg", "guide", "sheik"],
  ["0ovbvriy1HY", "counter", "sheik"], ["820utmlAqnU", "counter", "sheik"], ["zQSPMgGX1LU", "guide", "fox falco", "sheik"],
  // Captain Falcon
  ["nEtiGSeShK4", "guide", "captain-falcon"], ["sZQhGlHQ9uY", "guide", "captain-falcon"],
  ["kozPeTCcw5s", "guide", "captain-falcon"], ["cipX05p1He4", "guide", "captain-falcon"],
  ["v1caiTpjiIc", "guide", "captain-falcon"], ["-C1sTQdVSRA", "guide", "captain-falcon"],
  // Jigglypuff
  ["2r-dNCBuh_k", "guide", "jigglypuff"], ["ycpehXvkgsU", "guide", "jigglypuff"], ["GbD_Q_RDxTE", "guide", "jigglypuff"],
  ["9cDknSIc0Os", "guide", "jigglypuff"], ["phhJHO0gRdI", "guide", "jigglypuff"], ["9l3vKBfh_QA", "guide", "jigglypuff"],
  ["lyU9wdootjg", "counter", "jigglypuff"],
  // Peach
  ["2zUiyEvVSGw", "guide", "peach"], ["4z3zzQpT2tE", "guide", "peach"], ["59mYddryFw0", "guide", "peach"],
  ["3AD5VY2peas", "guide", "peach", "fox falco captain-falcon"], ["GjX8_hsuXtc", "guide", "peach"], ["4sbgHhJ5zvs", "guide", "peach"],
  // Ice Climbers
  ["wLJLSX_htYM", "guide", "ice-climbers"], ["59UMYKRMhws", "guide", "ice-climbers"], ["7t8FKLPSrjM", "guide", "ice-climbers"],
  ["mwD3bRniC5g", "counter", "ice-climbers"],
  // Samus, Luigi, Dr. Mario, Ganondorf, Roy, Pikachu, Kirby, Yoshi
  ["G-qmHasiFlw", "guide", "samus"], ["is0DOA5lYuw", "guide", "samus"], ["J1d0Ue4a0IQ", "guide", "samus"],
  ["hXzI1QMr-UU", "guide", "luigi"], ["1db7pFfSGKM", "guide", "luigi"], ["EXzQRb51xaw", "guide", "luigi"],
  ["7TnPsvGawAo", "guide", "dr-mario"], ["lTZR_CKz8fU", "guide", "dr-mario mario"],
  ["2ngKzPPgQNs", "guide", "ganondorf"], ["EmApv9btxko", "guide", "roy"], ["xWJzd8Zx7OA", "guide", "pikachu"],
  ["ME-crYf5w0A", "guide", "kirby"], ["DDGNdoN_1VQ", "guide", "kirby"],
  ["lRG7BSUl4EM", "guide", "yoshi"], ["Jpsvv1MklUY", "guide", "yoshi"],
  // Game-wide lessons (Matthew, 2026-12-04: "Yes, add them"), shown on the Melee page rather than a character's:
  // techniques, defence, neutral and punish ideas, practice, tournaments and doubles. Still left out: tier lists,
  // interviews, event coverage, trailers, quizzes, April Fools, opinion pieces, hack pack guides and the outdated
  // beginners' guide.
  // Basics and movement
  ["QF66L9UFvPo", "guide", ""], ["VfMV4POaOI0", "guide", ""], ["I6kSiiKUtZU", "guide", ""], ["WNuYq7_nwzY", "guide", ""],
  ["_EcPgWGiEhk", "guide", ""], ["vG3hIEI-oAk", "guide", ""], ["D_xDJM3jOYg", "guide", ""], ["Und9ekKDteM", "guide", ""],
  ["V94QbWZRoJw", "guide", ""], ["al8wxt8_CWw", "guide", "sheik"], ["jkPgYehKVY8", "guide", ""], ["H2O0aiXHeV4", "guide", ""],
  // Shields and defence
  ["MfSygwj1n8k", "guide", ""], ["_IQFgGm49aI", "guide", ""], ["E6PagsL9_hU", "guide", ""], ["okdOy40CG5w", "guide", ""],
  ["72aidPrzScA", "guide", ""], ["8pticpQ9o-g", "guide", ""], ["XdTLRNTABpw", "guide", ""], ["CO7YD9KqNhY", "guide", ""],
  ["LBTDLV_DUXI", "guide", ""], ["Eo2Lbs-KLRc", "guide", ""], ["_MMhcnkRwzw", "guide", ""],
  // Ledge, recovery and edgeguarding
  ["IyC8DX_v3QY", "guide", ""], ["UYbnDq85wIk", "guide", ""], ["HTxATH7OJRc", "guide", ""], ["TMNUaJDu1us", "guide", ""],
  ["7g_plfbXasE", "guide", ""], ["JRcbqdcehGU", "guide", ""], ["Ut-D3c4HfIg", "guide", ""], ["jLpMbemN_9M", "guide", ""],
  ["91S5X3SvY9U", "guide", ""],
  // Neutral, punish and game plans
  ["MCPC202uwR4", "guide", ""], ["ePIceAAybhE", "guide", ""], ["jwxZTlsaP8A", "guide", ""], ["WOUtxvNlxhw", "guide", ""],
  ["l_4SlUB31HU", "guide", ""], ["h4lIyiZ7Qek", "guide", ""], ["le7oEN0hWVI", "guide", ""], ["ZmRZd_CrBS0", "guide", ""],
  ["hhyuJUdmBvk", "guide", ""], ["m1O6e0qCGDA", "guide", ""], ["1pAmjaee8xM", "guide", ""], ["kTNl03-1fOM", "guide", ""],
  // Improving, mentality and tournaments
  ["MYN_OFUoCAY", "guide", ""], ["Lt9zdll1phA", "guide", ""], ["uXvKpe5MP0s", "guide", ""], ["AEQ7NTHPSeo", "guide", ""],
  ["_mw4C0K_LVs", "guide", ""], ["QyXRZ97pkKM", "guide", ""], ["wUqNAxYyU60", "guide", ""], ["Sd3xb1ELALE", "guide", ""],
  ["YePIBypk_DI", "guide", ""],
  // Doubles
  ["SM4ksLxJl8U", "guide", ""], ["mr3YUN15eOQ", "guide", ""], ["zciTTtA3YiI", "guide", ""], ["7JKhkyYkQRU", "guide", ""],
];
// Not about the game: the video's own housekeeping.
const SKIP = /^(start|intro|int|outro|end|ending|end screen|credits|patreon|subscribe\b.*|sponsor\b.*)$/i;
const secs = (t) => t.split(":").reduce((a, b) => a * 60 + Number(b), 0);

const out = [];
for (const [id, kind, chars, against] of VIDEOS) {
  const html = await (await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { "accept-language": "en" } })).text();
  const at = html.indexOf("ytInitialPlayerResponse = ");
  const player = JSON.parse(html.slice(at + 26, html.indexOf("};", at) + 1));
  const { title, shortDescription: desc, author } = player.videoDetails;
  if (author !== CHANNEL) throw new Error(`${id}: by ${author}, not ${CHANNEL}`);
  const items = [];
  for (const raw of desc.split("\n")) {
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
  out.push({ id, title, channel: CHANNEL, kind, characters: chars ? chars.split(" ") : [], against: against?.split(" "), items: ordered ? items : [] });
  console.log(`${ordered ? items.length : "x" + items.length}\t${title}`);
}

const body = out
  .map((v) => `  { id: ${JSON.stringify(v.id)}, title: ${JSON.stringify(v.title)}, channel: ${JSON.stringify(v.channel)}, kind: "${v.kind}", characters: ${JSON.stringify(v.characters)}, ${v.against ? `against: ${JSON.stringify(v.against)}, ` : ""}items: [${v.items.length ? "\n" + v.items.map(([s, n]) => `    [${s}, ${JSON.stringify(n)}],`).join("\n") + "\n  " : ""}] },`)
  .join("\n");
fs.writeFileSync(
  "src/lib/meleeGuides.data.ts",
  `// Generated by tools/melee-guides/build.mjs from SSBM Tutorials' YouTube video titles and descriptions (chapter
// names and times as the creator wrote them). Don't edit by hand; run the tool again.
import type { GuideVideo } from "./ultimateGuides.data";

export const MELEE_GUIDE_PLAYLISTS: Record<string, string> = ${JSON.stringify({ [CHANNEL]: PLAYLIST })};

export const MELEE_GUIDE_VIDEOS: GuideVideo[] = [
${body}
];
`,
);
console.log(`${out.reduce((n, v) => n + v.items.length, 0)} chapters in ${out.length} videos`);
