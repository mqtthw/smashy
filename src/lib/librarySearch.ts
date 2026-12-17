// Search across every character's resource library and course list (the curated links in
// essentials.ts), so search finds "armada peach", "fox combo" or "how do I ledge trap" even though
// those links aren't in the database. Safe in the browser.
import { characterName } from "./characters";
import { CHARACTER_COURSES, CHARACTER_LIBRARIES, clockTime, GAME_ESSENTIALS, guideVideoList, isCounterFor, LIBRARY_SECTIONS, libraryType, youtubeAt, type CommunityLink, type Essential } from "./essentials";
import { THIRD_CHAIR_VIDEOS } from "./thirdChairTechs.data";
import { guideNotes } from "./ultimateGuideNotes";
import { GAMES, type GameKey } from "./games";
import { matchCharacter } from "./hashtags";

/**
 * `character` is null for a game-wide resource (Melee essentials and general resources). `video`: from a guide
 * video's card on the character page (rounds 1203–1204), not the character's library.
 */
export type LibraryHit = { game: GameKey; character: string | null; name: string; section: string; link: CommunityLink; video?: true; note?: string };

const SECTION_LABEL = new Map(LIBRARY_SECTIONS);
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);

/** Filler in questions ("how do I ledge trap as fox") that shouldn't have to match anything. */
const FILLER = new Set(
  "a an and as at be best but by can do does doing for from get getting good help how i im in into is it its me my of on or play playing should the to vs what whats when where which who why with you your".split(" "),
);

/** Same idea, different spelling: the query word also matches these. */
const ALIASES: Record<string, string[]> = {
  edgeguard: ["edgeguarding", "edge"],
  edgeguarding: ["edgeguard", "edge"],
  ledgetrap: ["ledge"],
  ledgetrapping: ["ledge"],
  recover: ["recovery", "recovering"],
  recovery: ["recover", "recovering"],
  kill: ["kills", "killing", "ko"],
  ko: ["kill", "kills"],
  di: ["survival", "sdi"],
  oos: ["out", "shield"],
  beginner: ["beginners", "basics", "basic", "new", "starter"],
  combo: ["combos", "comboing", "bread", "confirm", "confirms"],
  matchup: ["matchups", "mu"],
  mu: ["matchup", "matchups"],
  frame: ["frames"],
};

/** Characters a search names, word by word ("how to beat puff as fox" → Jigglypuff, Fox), Melee and Ultimate first. */
export function charactersIn(q: string): { game: GameKey; character: string; name: string }[] {
  const terms = words(q).filter((w) => w.length >= 2 && !FILLER.has(w));
  const out: { game: GameKey; character: string; name: string }[] = [];
  for (const game of ["melee", "ultimate", "pplus", "smash64", "brawl", "smash4"] as GameKey[]) {
    for (const t of terms) {
      const key = matchCharacter(game, t);
      if (key && !out.some((o) => o.game === game && o.character === key)) out.push({ game, character: key, name: characterName(game, key) ?? key });
    }
  }
  return out;
}

/** Every link a search can find: game essentials and general resources, character libraries, courses. */
function* entries(): Generator<{ game: GameKey; character: string | null; link: CommunityLink; section: string; about?: string; video?: true; note?: string }> {
  for (const [game, list] of Object.entries(GAME_ESSENTIALS) as [GameKey, Essential[]][]) {
    for (const e of list) {
      // The description only supports a match ("fox" in "tested on Marth and Fox" isn't a Fox resource).
      yield { game, character: null, link: { group: "General Melee", title: e.title, url: e.url, by: e.credit?.replace(/^By /, "").replace(/\.$/, "") }, section: e.general ? "General resources" : "Essentials", about: e.why };
    }
  }
  for (const [game, libs] of Object.entries(CHARACTER_LIBRARIES) as [GameKey, NonNullable<(typeof CHARACTER_LIBRARIES)[GameKey]>][]) {
    for (const [character, lib] of Object.entries(libs)) {
      for (const link of lib.links) yield { game, character, link, section: SECTION_LABEL.get(libraryType(link)) ?? "" };
    }
  }
  // Every chapter of Third Chair's Melee guide videos (round 1203): one entry per tech, linking to its moment.
  for (const v of THIRD_CHAIR_VIDEOS) {
    const section = v.kind === "chaingrab" ? "Chaingrab guide" : v.kind === "tech" ? "Tech guide" : "Third Chair guide";
    for (const [at, name] of v.items) {
      yield { game: "melee", character: v.character, link: { group: "Practice", title: `${name} (at ${clockTime(at)})`, url: youtubeAt(v.id, at), by: "Third Chair" }, section, about: v.title, video: true };
    }
  }
  // Guide channels' videos (round 1204; Melee's SSBM Tutorials too): the video itself under each character it's
  // about, and each chapter.
  for (const game of ["ultimate", "melee", "pplus"] as const) for (const v of guideVideoList(game)) {
    const section = v.kind === "guide" ? "Guide video" : v.kind === "players" ? "Player video" : "Matchup video";
    // A game-wide lesson (round 1231) names no character: found once, for the game.
    const lead = v.characters[0] ?? null;
    if (!lead && !v.against?.length) yield { game, character: null, link: { group: "General Melee", title: v.title, url: youtubeAt(v.id), by: v.channel }, section: "Lesson video", video: true };
    for (const character of [...v.characters, ...(v.against ?? [])]) {
      yield { game, character, link: { group: "General Melee", title: v.title, url: youtubeAt(v.id), by: v.channel }, section: isCounterFor(v, character) ? "Matchup video" : v.kind === "players" ? "Player video" : "Guide video", video: true };
    }
    // Each part of a video's summary (rounds 1205–): found by what it teaches, linking to where that part starts.
    // Before the chapters, so a chapter that has a summary shows it (search keeps the first of two equal links).
    for (const n of guideNotes(v)) {
      yield { game, character: lead, link: { group: "Practice", title: `${n.chapter} (at ${clockTime(n.at)})`, url: youtubeAt(v.id, n.at), by: v.channel }, section, about: v.title, video: true, note: n.text };
    }
    for (const [at, name] of v.items) {
      yield { game, character: lead, link: { group: "Practice", title: `${name} (at ${clockTime(at)})`, url: youtubeAt(v.id, at), by: v.channel }, section, about: v.title, video: true };
    }
  }
  for (const [game, chars] of Object.entries(CHARACTER_COURSES) as [GameKey, NonNullable<(typeof CHARACTER_COURSES)[GameKey]>][]) {
    for (const [character, courses] of Object.entries(chars)) {
      for (const c of courses) {
        const link: CommunityLink = { group: "General Melee", title: `${c.title}: ${c.note}`, url: c.url, by: c.paid ? `${c.by} (paid course)` : c.by };
        yield { game, character, link, section: "Courses" };
      }
    }
  }
}

/**
 * Finds resources that actually fit the question. Filler words are ignored; every other word must
 * match the link's title or author, or name its character (nicknames like "puff" count), with the
 * section ("Combo videos") and game only as supporting matches. Something must hit the title or
 * author, unless the search is just a character, so weak matches don't show up. A word naming the
 * character ranks highest, then title, then author. A link shared by two characters appears once.
 */
export function searchLibrary(q: string, limit = 20, only?: { game: GameKey; character: string }): LibraryHit[] {
  const all = words(q).filter((w) => w.length >= 2);
  const terms = all.filter((w) => !FILLER.has(w)).slice(0, 8);
  if (!terms.length) return [];
  const hits: { hit: LibraryHit; score: number }[] = [];
  for (const { game, character, link, section, about, video, note } of entries()) {
    if (only && (game !== only.game || character !== only.character)) continue;
    const name = character ? (characterName(game, character) ?? character) : GAMES[game].short;
    const charWords = character ? words(name) : [];
    const gameWords = new Set(words(`${GAMES[game].short} ${game === "ultimate" ? "ssbu" : game === "melee" ? "ssbm" : ""}`));
    const title = words(link.title);
    const by = words(link.by ?? "");
    const sectionWords = words(`${section} ${about ?? ""}`);
    const noteWords = note ? words(note) : [];
    let score = 0;
    let strong = false; // a title or author match
    let onlyCharacter = true;
    const ok = terms.every((t) => {
      const forms = [t, ...(ALIASES[t] ?? [])];
      const has = (list: string[]) => list.some((w) => forms.some((f) => w.startsWith(f)));
      if (character && (has(charWords) || matchCharacter(game, t) === character)) return (score += 4);
      if (gameWords.has(t)) return true;
      onlyCharacter = false;
      if (has(title)) return (strong = true), (score += 3);
      if (has(by)) return (strong = true), (score += 2);
      if (has(noteWords)) return (strong = true), (score += 1.5);
      if (has(sectionWords)) return (score += 1);
      // "ledgetrap" written as one word still finds "ledge trap"
      if (t.length > 6 && title.join("").includes(t)) return (strong = true), (score += 2);
      // ...and a word run together in the title ("ShineGrab", "WallTechJump") still finds "grab", "tech"
      if (t.length >= 4 && title.some((w) => w.length > t.length && w.includes(t))) return (strong = true), (score += 2);
      return false;
    });
    // Inside one character's library, naming the character alone ("marth" on Marth's page) shows everything.
    if (!ok || !(strong || onlyCharacter)) continue;
    // Shared links (Peach and Daisy share a library): prefer the copy whose title names the character.
    // The whole name ("mr game watch"), so the word "watch" alone doesn't count as naming Mr. Game & Watch.
    const named = charWords.length && ` ${title.join(" ")} `.includes(` ${charWords.join(" ")} `) ? 0.5 : 0;
    // On a tie, the game-wide pick (e.g. Slippi itself) comes before a library link that mentions it.
    const gameWide = character ? 0 : 1;
    // A title that is just the search ("Shine Grab" for "shine grab") comes before one that only contains it
    // ("Shine Up B Grab Ledge"). The part in brackets ("(at 3:20)", "(video)") doesn't count.
    const bare = words(link.title.replace(/\s*\([^)]*\)\s*$/, "")).filter((w) => !FILLER.has(w));
    const exact = bare.length > 0 && bare.length === terms.length && bare.every((w) => terms.includes(w)) ? 2 : 0;
    hits.push({ hit: { game, character, name, section, link, ...(video ? { video } : {}), ...(note ? { note } : {}) }, score: score + named + gameWide + exact });
  }
  const seen = new Set<string>();
  return hits
    .sort((a, b) => b.score - a.score)
    .filter(({ hit }) => !seen.has(hit.link.url) && seen.add(hit.link.url))
    .slice(0, limit)
    .map(({ hit }) => hit);
}
