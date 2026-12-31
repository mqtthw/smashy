// The frame data search box (round 1689): a character, a move, or both, the way players say them: "fox up smash",
// "falcon knee", "puff rest", "marth fsmash", "shine".
import index from "./frameData/index.json";
import { CHARACTERS } from "./characters";
import { matchCharacter } from "./hashtags";

type Entry = string | string[];
const INDEX = index as Record<string, Entry[]>;
export type FoundMove = { who: string; k: string; n?: string; o?: string; w?: "ground" | "air" };
const read = (who: string, e: Entry): FoundMove => (typeof e === "string" ? { who, k: e } : { who, k: e[0], n: e[1], o: e[2] || undefined, w: (e[3] || undefined) as FoundMove["w"] });

const compact = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");

// What players type for each ordinary move, besides its name.
const SAID: Record<string, string> = {
  nair: "nair neutralair", fair: "fair forwardair fowardair", bair: "bair backair", uair: "uair upair", dair: "dair downair",
  jab1: "jab jab1", jab2: "jab2", jab3: "jab3", rapidJab: "rapidjab multijab gentleman", dashAttack: "da dashattack",
  ftilt: "ftilt forwardtilt", utilt: "utilt uptilt", dtilt: "dtilt downtilt", fsmash: "fsmash forwardsmash", usmash: "usmash upsmash", dsmash: "dsmash downsmash",
  grab: "grab", dashGrab: "dashgrab jcgrab", pummel: "pummel", fthrow: "fthrow forwardthrow", bthrow: "bthrow backthrow", uthrow: "uthrow upthrow", dthrow: "dthrow downthrow", zair: "zair grapple tether",
  spotDodge: "spotdodge", rollForward: "roll", rollBack: "backroll", airDodge: "airdodge wavedash", tech: "tech techinplace", techForward: "techroll", wallTech: "walltech",
  ledgeAttack: "ledgeattack getupattack", ledgeRoll: "ledgeroll", ledgeJump: "ledgejump tournamentwinner", ledgeClimb: "ledgegetup",
};
const SPECIAL: Record<string, string> = { nb: "neutralb neutralspecial b", sb: "sideb sidespecial", ub: "upb upspecial recovery", db: "downb downspecial" };
// Moves with a name of their own among players.
const NICKNAMES: [string, string, string][] = [
  ["captain-falcon", "fair", "knee"], ["captain-falcon", "dair", "stomp"], ["ganondorf", "dair", "stomp"], ["captain-falcon", "jab3", "gentleman"], ["fox", "db", "shine"], ["falco", "db", "shine"], ["fox", "nb", "laser"], ["falco", "nb", "laser"],
  ["falco", "sb", "phantasm"], ["fox", "sb", "illusion"], ["fox", "ub", "firefox"], ["falco", "ub", "firebird"], ["jigglypuff", "db", "rest"], ["marth", "nb", "shieldbreaker"], ["marth", "ub", "dolphinslash"],
  ["marth", "dair", "spike kenseal"], ["falco", "dair", "spike pillar"], ["luigi", "sb-misfire", "misfire"], ["peach", "db", "turnip"], ["sheik", "nb", "needles"], ["ness", "ub-2", "pkt2"], ["samus", "zair", "grapple"],
  ["captain-falcon", "sb", "raptorboost"], ["ganondorf", "utilt", "volcano"], ["mr-game-and-watch", "sb-9", "judge9 hammer9"], ["dr-mario", "nb", "pills"], ["yoshi", "db", "groundpound"], ["donkey-kong", "nb-full", "donkeypunch"],
];

/** Example searches: a click away from moves players look up. */
export const EXAMPLES: [who: string, key: string][] = [["fox", "usmash"], ["marth", "fsmash"], ["captain-falcon", "fair"], ["fox", "db"], ["jigglypuff", "db"], ["falco", "dair"], ["sheik", "fair"], ["peach", "dsmash"]];
export const exampleMove = (who: string, key: string) => INDEX[who].map((e) => read(who, e)).find((m) => m.k === key)!;

/** Every move of one character, as the search knows them. */
export const movesOfCharacter = (who: string): FoundMove[] => (INDEX[who] ?? []).map((e) => read(who, e));

/** Which characters the start of what was typed can mean, and the words left over for the move. */
function split(typed: string): { who: string[]; rest: string }[] {
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const out: { who: string[]; rest: string }[] = [];
  const named = (part: string) => {
    const w = compact(part);
    if (!w) return [];
    const nick = matchCharacter("melee", w);
    const starts = w.length > 1 ? CHARACTERS.melee.filter((c) => compact(c.name).startsWith(w)).map((c) => c.key) : [];
    return nick ? [nick, ...starts.filter((k) => k !== nick)] : starts;
  };
  for (let n = Math.min(3, words.length); n > 0; n--) {
    const front = named(words.slice(0, n).join(" "));
    if (front.length) out.push({ who: front, rest: words.slice(n).join(" ") });
    // "up smash fox" too.
    const back = n < words.length ? named(words.slice(-n).join(" ")) : [];
    if (back.length) out.push({ who: back, rest: words.slice(0, -n).join(" ") });
  }
  return out;
}

/** What a move answers to: its name (in the page's language), what players type, a special's button and nickname. */
function answers(m: FoundMove, name: (m: FoundMove) => string): string[] {
  const special = m.n ? `${SPECIAL[m.k.slice(0, 2)] ?? ""} ${compact(m.n)}` : (SAID[m.k] ?? "");
  const nick = NICKNAMES.filter(([w, k]) => w === m.who && k === m.k).map(([, , n]) => n);
  return [compact(name(m)), ...`${special} ${nick.join(" ")}`.split(" ").filter(Boolean), compact(m.k)];
}
/** 3 it's exactly that, 2 starts with it, 1 has it, 0 no. */
function fits(m: FoundMove, q: string, name: (m: FoundMove) => string): number {
  const said = answers(m, name);
  return said.includes(q) ? 3 : said.some((s) => s.startsWith(q)) ? 2 : q.length > 2 && said.some((s) => s.includes(q)) ? 1 : 0;
}

/** Characters and moves for what was typed, best first. */
export function searchFrames(typed: string, name: (m: FoundMove) => string, most = 12): { characters: string[]; moves: FoundMove[] } {
  const q = compact(typed);
  if (!q) return { characters: [], moves: [] };
  const characters: string[] = [];
  const scored = new Map<string, { m: FoundMove; s: number }>();
  const add = (m: FoundMove, s: number) => {
    const id = `${m.who}/${m.k}`;
    if (s > (scored.get(id)?.s ?? 0)) scored.set(id, { m, s });
  };
  for (const { who, rest } of split(typed)) {
    const r = compact(rest);
    for (const [i, w] of who.entries()) {
      if (!r) {
        if (!characters.includes(w)) characters.push(w);
      } else for (const e of INDEX[w] ?? []) {
        const m = read(w, e);
        const s = fits(m, r, name);
        if (s) add(m, 10 + s - i * 0.1);
      }
    }
  }
  if (q.length > 1) for (const w of Object.keys(INDEX)) for (const e of INDEX[w]) {
    const m = read(w, e);
    const s = fits(m, q, name);
    if (s) add(m, s);
  }
  return { characters: characters.slice(0, 6), moves: [...scored.values()].sort((a, b) => b.s - a.s).slice(0, most).map((x) => x.m) };
}

/** Whether a move on a character's own page fits its filter box. */
export const moveFits = (m: FoundMove, typed: string, name: (m: FoundMove) => string) => !compact(typed) || fits(m, compact(typed), name) > 0;
