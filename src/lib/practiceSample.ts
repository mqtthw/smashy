// Sample plans (rounds 1365, 1373, 1376, 1377 and 1378, Matthew: "create a sample melee fox practice Board with routines"): a board,
// two or three routines, a week and a tree for a Melee Fox, Marth, Falco, Sheik, Captain Falcon, Peach, Jigglypuff, Ice Climbers, Pikachu, Luigi, Samus, Yoshi, Ganondorf, Dr. Mario, Donkey Kong, Mewtwo or Mario, so a new player sees what a filled-in practice page looks like and
// can make it theirs. Nothing here is Smashy's own advice: every drill and every step of the flowchart is one of the
// community guides already on the site (lib/practiceGuides.ts), credited on the board, in the player's language.
import { LANGS, type Lang } from "./i18n/base";
import { cleanDoc, cleanGoal, cleanRoutine, LIMITS, newId, type Goal, type PracticeDoc, type Routine } from "./practice";
import { BOARD, boardId, shapeHeight, type Board, type BoardItem, type Link } from "./practiceBoard";
import { focusGoal, setFocus } from "./practiceFocus";
import { GUIDES, guideRoutine, type Guide, type GuideStep } from "./practiceGuides";
import { addCharacter, addNode, childrenOf, cleanTree, patchNode, type Tree } from "./practiceTree";

/** `week`: for each weekday (Sunday first), the id of that day's routine or "". The board's goal pin points at `goal`. */
export type SamplePlan = { goal: Goal; routines: Routine[]; week: string[]; board: Board; tree: Tree; credits: string[] };
export type SampleWords = {
  /** The chalk title on the board. */
  title: string;
  /** The note that says whose chart it is. */
  credit: (by: string, title: string) => string;
  /** The label over the bottom row of notes when they are solo drills (otherwise it is that guide's routine name, which names its maker). */
  drills: (by: string) => string;
  /** The six starting areas, in the tree's order (neutral, punish, recovery, edgeguarding, defense, matchups), then "Ledge" and "Movement". */
  areas: string[];
  ledge: string;
  movement: string;
};

export const SAMPLES = ["fox", "marth", "falco", "sheik", "captain-falcon", "peach", "jigglypuff", "ice-climbers", "pikachu", "luigi", "samus", "yoshi", "ganondorf", "dr-mario", "donkey-kong", "mewtwo", "mario"] as const;
export type SampleKey = (typeof SAMPLES)[number];
export const isSample = (v: string): v is SampleKey => (SAMPLES as readonly string[]).includes(v);

/**
 * What a sample is made of. `guides`: two or three guides from lib/practiceGuides.ts (two where the site has only
 * one for the character: that one and the general movement guide). `chart` is drawn on the board and
 * is the goal; `row` gives the bottom row of notes; `daily` is the routine for Monday, Wednesday and Friday (the
 * other two take Tuesday and Thursday). In the tree, `vs` puts a character under an area with a guide's summary and
 * routine, and `drills` puts a routine's block under an area (0-5, or 6 for the extra area).
 */
type Spec = {
  guides: string[];
  chart: number;
  row: number;
  daily: number;
  /** Draw the chart as a two-level flowchart (its first two cases, then what follows the first); otherwise its cases side by side. */
  flow?: true;
  /** Which of the row guide's steps to show; otherwise the first three that fit a note in every language. */
  rowSteps?: number[];
  extra: "ledge" | "movement";
  vs: { area: number; guide: number; who: string; mark: 1 | 2 }[];
  drills: { area: number; guide: number; block: number; mark?: 1 }[];
};
const SPECS = {
  fox: {
    guides: ["cody-fox-marth-edgeguard", "pipsqueak-fox-falcon-edgeguard", "ssbmt-fox-practice-drills"],
    chart: 0,
    row: 2,
    daily: 2,
    flow: true,
    rowSteps: [1, 3, 4],
    extra: "ledge",
    vs: [{ area: 3, guide: 0, who: "marth", mark: 1 }, { area: 3, guide: 1, who: "captain-falcon", mark: 2 }],
    drills: [{ area: 1, guide: 2, block: 1 }, { area: 1, guide: 2, block: 2 }, { area: 6, guide: 2, block: 3 }],
  },
  marth: {
    guides: ["kodorin-marth-practice-plan", "ppmd-marth-foundations", "ppmd-movement-practice"],
    chart: 0,
    row: 1,
    daily: 0,
    extra: "movement",
    vs: [{ area: 5, guide: 0, who: "fox", mark: 1 }],
    drills: [{ area: 0, guide: 0, block: 3 }, { area: 0, guide: 1, block: 2 }, { area: 1, guide: 0, block: 4 }, { area: 6, guide: 2, block: 1 }, { area: 6, guide: 2, block: 3 }],
  },
  falco: {
    guides: ["ssbmt-falco-practice", "mang0-falco-fox-review", "ppmd-movement-practice"],
    chart: 0,
    row: 1,
    daily: 0,
    extra: "movement",
    vs: [{ area: 5, guide: 1, who: "fox", mark: 2 }],
    drills: [{ area: 0, guide: 0, block: 1, mark: 1 }, { area: 0, guide: 0, block: 2 }, { area: 1, guide: 0, block: 3 }, { area: 6, guide: 2, block: 1 }, { area: 6, guide: 2, block: 3 }],
  },
} as Record<SampleKey, Spec>;

SPECS.sheik = {
  guides: ["m2k-sheik-salem", "pipsqueak-sheik-falcon-edgeguard", "ssbmt-sheik-practice"],
  chart: 0,
  row: 1,
  daily: 2,
  extra: "movement",
  vs: [{ area: 3, guide: 1, who: "captain-falcon", mark: 1 }],
  drills: [{ area: 0, guide: 0, block: 2 }, { area: 0, guide: 2, block: 3 }, { area: 1, guide: 0, block: 3 }, { area: 1, guide: 2, block: 4 }, { area: 6, guide: 2, block: 1 }],
};
SPECS["captain-falcon"] = {
  guides: ["s2j-falcon-approach", "ssbmt-falcon-practice", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 1,
  extra: "movement",
  vs: [],
  drills: [{ area: 0, guide: 0, block: 1, mark: 1 }, { area: 0, guide: 0, block: 2 }, { area: 0, guide: 1, block: 1 }, { area: 1, guide: 1, block: 2 }, { area: 1, guide: 1, block: 3 }, { area: 6, guide: 2, block: 1 }, { area: 6, guide: 2, block: 3 }],
};
SPECS.peach = {
  guides: ["armada-peach-tips", "cdk-peach-practice", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 1,
  extra: "movement",
  vs: [],
  drills: [{ area: 0, guide: 0, block: 1, mark: 1 }, { area: 0, guide: 1, block: 2 }, { area: 6, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};
SPECS.jigglypuff = {
  guides: ["hbox-puff-marth", "ssbmt-jigglypuff-practice", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 1,
  extra: "movement",
  vs: [{ area: 5, guide: 0, who: "marth", mark: 1 }],
  drills: [{ area: 0, guide: 1, block: 1 }, { area: 0, guide: 1, block: 2 }, { area: 1, guide: 1, block: 3 }, { area: 3, guide: 0, block: 1 }, { area: 6, guide: 2, block: 1 }, { area: 6, guide: 2, block: 3 }],
};
SPECS["ice-climbers"] = {
  guides: ["slug-ice-climbers-tech", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 0, guide: 0, block: 2 }, { area: 0, guide: 0, block: 3 }, { area: 1, guide: 0, block: 1, mark: 1 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};
SPECS.pikachu = {
  guides: ["axe-pikachu-marth", "ppmd-movement-practice"],
  chart: 0,
  row: 0,
  daily: 0,
  extra: "movement",
  vs: [{ area: 5, guide: 0, who: "marth", mark: 1 }],
  drills: [{ area: 0, guide: 0, block: 2 }, { area: 4, guide: 0, block: 1 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};
SPECS.luigi = {
  guides: ["ssbmt-luigi-game-plan", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 0, guide: 0, block: 1, mark: 1 }, { area: 0, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};
SPECS.samus = {
  guides: ["hugs-samus-neutral", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 0, guide: 0, block: 1, mark: 1 }, { area: 4, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};
SPECS.yoshi = {
  guides: ["amsa-yoshi-beginner-tips", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 1, guide: 0, block: 1, mark: 1 }, { area: 4, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};
SPECS.ganondorf = {
  guides: ["mekk-ganondorf-crash-course", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 1, guide: 0, block: 1, mark: 1 }, { area: 1, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};

SPECS["dr-mario"] = {
  guides: ["franz-doc-crash-course", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 1, guide: 0, block: 1, mark: 1 }, { area: 3, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};

SPECS["donkey-kong"] = {
  guides: ["junebug-dk-crash-course", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 1, guide: 0, block: 1, mark: 1 }, { area: 1, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};

SPECS.mewtwo = {
  guides: ["junebug-mewtwo-melee", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 0, guide: 0, block: 1, mark: 1 }, { area: 1, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};

SPECS.mario = {
  guides: ["junebug-mario-melee", "ppmd-movement-practice"],
  chart: 0,
  row: 1,
  daily: 0,
  extra: "movement",
  vs: [],
  drills: [{ area: 1, guide: 0, block: 1, mark: 1 }, { area: 3, guide: 0, block: 2 }, { area: 6, guide: 1, block: 1 }, { area: 6, guide: 1, block: 3 }],
};

const guide = (key: string): Guide => GUIDES.find((g) => g.key === key)!;
const rowNote = (step: GuideStep, lang: Lang): string => `${step.when[lang]}: ${step.then[lang]}`;

/** The chart, the bottom row of notes, a stage and the goal. Laid out for the whole 2400 x 1500 board. */
function sampleBoard(key: SampleKey, lang: Lang, words: SampleWords, goalId: string): Board {
  const spec = SPECS[key];
  const flow = guide(spec.guides[spec.chart]);
  const row = guide(spec.guides[spec.row]);
  const items: BoardItem[] = [];
  const links: Link[] = [];
  const put = (it: Omit<BoardItem, "id">): string => {
    const id = boardId();
    items.push({ ...it, id });
    return id;
  };
  const join = (a: string, b: string, c = 0) => links.push({ id: boardId(), a, b, c });
  /** Up to six cases side by side: what happens in a shape, what to do in a note under it. */
  const cases = (from: string, steps: GuideStep[], y: number) =>
    steps.slice(0, 6).forEach((step, i) => {
      const x = 24 + i * 394;
      const when = put({ k: "shape", s: "round", x, y, w: 364, c: 3, text: step.when[lang] });
      join(from, when, 3);
      join(when, put({ k: "note", x, y: y + shapeHeight({ w: 364, s: "round" }) + 26, w: 364, c: 3, text: step.then[lang] }), 3);
    });

  put({ k: "sticker", x: 24, y: 16, w: 80, c: 0, text: `melee/${key}` });
  put({ k: "text", x: 120, y: 34, w: 800, c: 1, text: words.title });
  put({ k: "note", x: 1790, y: 20, w: 420, c: 0, text: words.credit(flow.by, flow.title[lang]) });
  const root = put({ k: "shape", s: "oval", x: 970, y: 120, w: 460, c: 0, text: flow.title[lang] });
  // Side by side: the first six cases whose words fit a note in every language.
  const charted = spec.flow ? [] : flow.steps.flatMap((s) => [s, ...(s.next ?? [])]).filter((s) => LANGS.every((l) => s.then[l].length < BOARD.text)).slice(0, 6);
  if (spec.flow) {
    // A flowchart with a second level: its two cases, and what can follow the first.
    const [low, high] = flow.steps;
    const lowId = put({ k: "shape", s: "rect", x: 640, y: 400, w: 340, c: 1, text: low.when[lang] });
    const highId = put({ k: "shape", s: "rect", x: 1420, y: 400, w: 340, c: 1, text: high.when[lang] });
    join(root, lowId);
    join(root, highId);
    join(lowId, put({ k: "note", x: 230, y: 400, w: 380, c: 1, text: low.then[lang] }), 1);
    join(highId, put({ k: "note", x: 1790, y: 400, w: 400, c: 1, text: high.then[lang] }), 1);
    cases(lowId, low.next ?? [], 620);
  } else cases(root, charted, 400);

  // Along the bottom: a stage to draw on, up to three more notes (from another guide, or the rest of this one), and the goal.
  put({ k: "stage", x: 24, y: 1200, w: 440, c: 0, text: "battlefield" });
  put({ k: "text", x: 500, y: 1168, w: 900, c: 4, text: spec.rowSteps ? words.drills(row.by) : row.routine.name[lang] });
  const fits = (step: GuideStep) => LANGS.every((l) => rowNote(step, l).length < BOARD.text);
  const picked = spec.rowSteps ? spec.rowSteps.map((i) => row.steps[i]) : row.steps.filter((s) => fits(s) && !charted.includes(s)).slice(0, 3);
  picked.forEach((step, i) => put({ k: "note", x: 500 + i * 384, y: 1222, w: 364, c: 4, text: rowNote(step, lang) }));
  put({ k: "goal", x: 1680, y: 1222, w: 320, c: 0, text: "", goal: goalId });
  return { items, strokes: [], links };
}

/** A sample plan, in a language. Fresh ids every time it's made. */
export function samplePlan(key: SampleKey, lang: Lang, words: SampleWords, now = new Date()): SamplePlan {
  const spec = SPECS[key];
  const guides = spec.guides.map(guide);
  // Cleaned here, so a long name is cut the same way now as when it is saved.
  const routines = guides.map((g) => cleanRoutine(guideRoutine(g, lang, newId))!);
  const goal = cleanGoal({ id: newId(), text: routines[spec.chart].name, link: guides[spec.chart].url, created: now.toISOString() })!;
  // With two guides, the other one takes both Tuesday and Thursday.
  const [tue, thu = tue] = guides.map((_, i) => i).filter((i) => i !== spec.daily);

  // The tree: the character with the usual areas and one more; matchups and drills where the guides put them.
  const top = addCharacter([], "", "melee", key, words.areas)!;
  let tree = addNode(top.tree, top.id, { title: spec.extra === "ledge" ? words.ledge : words.movement })!.tree;
  const areas = childrenOf(tree, top.id);
  for (const v of spec.vs) {
    const who = addCharacter(tree, areas[v.area].id, "melee", v.who, [])!;
    tree = patchNode(who.tree, who.id, { note: guides[v.guide].about[lang], routine: routines[v.guide].id, mark: v.mark });
  }
  for (const d of spec.drills) {
    const made = addNode(tree, areas[d.area].id, { title: routines[d.guide].blocks[d.block].title })!;
    tree = patchNode(made.tree, made.id, { routine: routines[d.guide].id, mark: d.mark ?? 0 });
  }

  return {
    goal,
    routines: [...new Set([routines[spec.daily], routines[tue], routines[thu]])],
    // One routine on Monday, Wednesday and Friday; the others on Tuesday and Thursday; the weekend free.
    week: ["", routines[spec.daily].id, routines[tue].id, routines[spec.daily].id, routines[thu].id, routines[spec.daily].id, ""],
    board: sampleBoard(key, lang, words, goal.id),
    tree,
    credits: [...new Set(guides.map((g) => g.by))],
  };
}
export const foxSample = (lang: Lang, words: SampleWords, now = new Date()): SamplePlan => samplePlan("fox", lang, words, now);

/** Whether using the sample would put its board over one the player has drawn. */
export const boardInUse = (d: PracticeDoc): boolean => d.board.items.length + d.board.strokes.length > 0;

/**
 * Makes a sample the player's own. Routines and the goal they already have (by name) aren't doubled; only free days
 * of their week are filled; their board is kept unless it's empty or they said to replace it; the tree is added
 * unless they already have that character at the top. The goal becomes the focus if they have none. Null when the
 * routines or the goal don't fit.
 */
export function takeSample(d: PracticeDoc, plan: SamplePlan, replaceBoard: boolean, now = new Date()): PracticeDoc | null {
  const mine = (r: Routine) => d.routines.find((x) => x.name === r.name);
  const fresh = plan.routines.filter((r) => !mine(r));
  const goalHave = d.goals.find((g) => g.text === plan.goal.text);
  if (d.routines.length + fresh.length > LIMITS.routines || (!goalHave && d.goals.length >= LIMITS.goals)) return null;
  const routineId = (id: string): string => {
    const r = plan.routines.find((x) => x.id === id);
    return r ? (mine(r)?.id ?? r.id) : "";
  };
  const goalId = goalHave?.id ?? plan.goal.id;
  const top = plan.tree.find((n) => !n.parent);
  const hasTree = d.tree.some((n) => !n.parent && top && n.icon.split("/").slice(0, 2).join("/") === top.icon);
  const tree = hasTree ? d.tree : cleanTree([...d.tree, ...plan.tree.map((n) => ({ ...n, routine: routineId(n.routine) }))]);
  const doc = cleanDoc({
    ...d,
    goals: goalHave ? d.goals : [...d.goals, plan.goal],
    routines: [...d.routines, ...fresh],
    week: d.week.map((id, day) => id || routineId(plan.week[day])),
    board: replaceBoard || !boardInUse(d) ? { ...plan.board, items: plan.board.items.map((x) => (x.k === "goal" ? { ...x, goal: goalId } : x)) } : d.board,
    // A tree that didn't fit whole isn't added in part.
    tree: tree.length === d.tree.length + plan.tree.length ? tree : d.tree,
  });
  return focusGoal(doc) ? doc : setFocus(doc, goalId, now);
}
