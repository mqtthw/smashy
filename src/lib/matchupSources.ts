// What Smashy already has about one matchup (round 1261, item 2 of docs/review-midlevel-melee-2026-12-09.md): the
// curated guide videos, their chapters and summaries, Third Chair chaingrab parts and character library links that
// name the pair, from both sides. Facts and sources only: no ratings, no "favoured". Static data, safe in the browser.
import { CHARACTER_LIBRARIES, guideVideoList, type CommunityLink } from "./essentials";
import type { GuideVideo } from "./ultimateGuides.data";
import type { GameKey } from "./games";
import { matchCharacter as matchCharacterRaw } from "./hashtags";
import { THIRD_CHAIR_VIDEOS } from "./thirdChairTechs.data";
import { guideNotes } from "./ultimateGuideNotes";

/** A moment in a video: a chapter or a summary that names the other character. */
export type MatchupMoment = { video: { id: string; title: string; channel: string }; at: number; label: string; note?: string };

export type MatchupSources = {
  /** Videos made for this exact pair, from `character`'s side. */
  guides: GuideVideo[];
  /** The same pair from the opponent's side. */
  otherSide: GuideVideo[];
  /** How to beat the opponent with any character, and other characters' guides against them. */
  beating: GuideVideo[];
  /** Chapters and summaries in other videos that name the opponent (or, in the opponent's videos, `character`). */
  moments: MatchupMoment[];
  /** Library links of either character that name the other. */
  links: { owner: string; link: CommunityLink }[];
};

const tokens = (s: string) => s.replace(/&/g, " and ").split(/[^A-Za-z0-9.']+/).filter(Boolean);

/**
 * The characters a text names, longest names first, so "Young Link" is Young Link and not Link, "Captain Falcon"
 * one character, and "Dr. Mario" not Mario.
 */
export function charactersNamed(game: GameKey, text: string): Set<string> {
  const memo = (namedMemo[game] ??= new Map());
  const known = memo.get(text);
  if (known) return known;
  const w = tokens(text);
  const out = new Set<string>();
  for (let i = 0; i < w.length; ) {
    let hit = 0;
    for (let n = Math.min(4, w.length - i); n >= 1 && !hit; n--) {
      const key = matchCharacter(game, w.slice(i, i + n).join(""));
      if (key) { out.add(key); hit = n; }
    }
    i += hit || 1;
  }
  memo.set(text, out);
  return out;
}

// Each chapter and summary is read once per game, then every matchup page and picker reuses it.
const namedMemo: Partial<Record<GameKey, Map<string, Set<string>>>> = {};
const wordMemo = new Map<string, string | null>();
function matchCharacter(game: GameKey, word: string): string | null {
  const k = game + ":" + word.toLowerCase();
  let v = wordMemo.get(k);
  if (v === undefined) wordMemo.set(k, (v = matchCharacterRaw(game, word)));
  return v;
}

const notesMemo = new Map<string, ReturnType<typeof guideNotes>>();
const notesOf = (v: GuideVideo) => {
  let n = notesMemo.get(v.id);
  if (!n) notesMemo.set(v.id, (n = guideNotes(v)));
  return n;
};

const names = (game: GameKey, text: string, key: string) => charactersNamed(game, text).has(key);

export function matchupSources(game: GameKey, character: string, opponent: string): MatchupSources {
  const all = guideVideoList(game);
  const guides = all.filter((v) => v.characters.includes(character) && v.against?.includes(opponent));
  const otherSide = all.filter((v) => v.characters.includes(opponent) && v.against?.includes(character));
  const beating = all.filter(
    (v) => !guides.includes(v) && ((v.kind === "counter" && v.characters.includes(opponent)) || (v.against?.includes(opponent) && !v.characters.includes(character))),
  );
  const whole = new Set([...guides, ...otherSide, ...beating].map((v) => v.id));

  // Moments: in this character's videos and game-wide lessons, parts naming the opponent; in the opponent's
  // own videos, parts naming this character.
  const moments: MatchupMoment[] = [];
  const seen = new Set<string>();
  const add = (video: MatchupMoment["video"], at: number, label: string, note?: string) => {
    const k = `${video.id}@${at}`;
    if (!seen.has(k)) { seen.add(k); moments.push({ video, at, label, note }); }
  };
  for (const v of all) {
    if (whole.has(v.id)) continue;
    const mine = v.characters.includes(character) || (!v.characters.length && !v.against?.length);
    const theirs = v.characters.includes(opponent) && !v.characters.includes(character);
    const target = mine ? opponent : theirs ? character : null;
    if (!target) continue;
    for (const [at, label] of v.items) if (names(game, label, target)) add(v, at, label);
    for (const n of notesOf(v)) if (names(game, n.text, target)) add(v, n.at, n.chapter || v.title, n.text);
  }
  if (game === "melee") {
    for (const v of THIRD_CHAIR_VIDEOS) {
      const target = v.character === character ? opponent : v.character === opponent ? character : null;
      if (!target) continue;
      const video = { id: v.id, title: v.title, channel: "Third Chair" };
      for (const [at, label] of v.items) if (names(game, label, target)) add(video, at, label);
    }
  }

  const libs = CHARACTER_LIBRARIES[game] ?? {};
  const links = [
    ...(libs[character]?.links ?? []).filter((l) => names(game, l.title, opponent)).map((link) => ({ owner: character, link })),
    ...(libs[opponent]?.links ?? []).filter((l) => names(game, l.title, character)).map((link) => ({ owner: opponent, link })),
  ];

  return { guides, otherSide, beating, moments, links };
}

/** How many built-in sources a matchup has (for the picker and for skipping empty pages). */
export function matchupSourceCount(s: MatchupSources): number {
  return s.guides.length + s.otherSide.length + s.beating.length + s.moments.length + s.links.length;
}

/**
 * The picker's counts with the built-in sources added (Melee and P+ only: going through Ultimate's whole library
 * for every opponent costs about a second of server time the first time).
 */
export function withBuiltInCounts(game: GameKey, character: string, counts: Map<string, number>, opponents: string[]): Map<string, number> {
  if (game !== "melee" && game !== "pplus") return counts;
  const out = new Map(counts);
  for (const o of opponents) {
    if (o === character) continue;
    const n = matchupSourceCount(matchupSources(game, character, o));
    if (n) out.set(o, (out.get(o) ?? 0) + n);
  }
  return out;
}
