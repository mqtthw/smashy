// The tree as a flow (round 1586, Matthew, about his matchup gameplans in the outline: "The info is good but a
// better visual", then "make a visual on smashy"). The same branches, drawn left to right: what's under the open
// branch becomes cards, each branch in a card is a box, and its notes are the box beside it. A note that says
// "-> 2.1" links to the branch whose name starts with 2.1, so "what happens next" is one click.
import { BOARD, boardFull, boardId, shapeHeight, type Board, type BoardItem, type Link } from "./practiceBoard";
import { childrenOf, pathTo, under, type Mark, type Tree, type TreeNode } from "./practiceTree";

/** The number a branch's name starts with ("2.1" from "2.1 You grabbed him"), or "". Needs a dot, so "3 stocks" isn't one. */
export const leadNumber = (title: string): string => title.match(/^\s*(\d{1,2}(?:\.\d{1,2}){1,3})(?=[\s.:)]|$)/)?.[1] ?? "";

/** One line of a note. `lead`: it began with an arrow, so it's an answer and not a detail under one. */
export type FlowLine = { text: string; lead: boolean };
export type FlowJump = { id: string; title: string };
export type FlowNote = { lines: FlowLine[]; jumps: FlowJump[] };
/** A branch as a box, with the branches under it as boxes of their own. */
export type FlowStep = FlowNote & { id: string; title: string; icon: string; mark: Mark; steps: FlowStep[] };

const ARROW = "(?:->|=>|→|⇒)";
const NUMBER = "\\d{1,2}(?:\\.\\d{1,2}){1,3}";
// "-> 2.1", "-> 2.1 / 2.2", "-> 2.1 or 2.4": an arrow, then one or more numbers.
const JUMP = new RegExp(`\\s*${ARROW}\\s*(${NUMBER}(?:\\s*(?:/|,|or)\\s*${NUMBER})*)(?![\\d%])`, "g");

/** The branches a note can link to: every numbered branch under the same top branch, by its number. First one wins. */
export function flowNumbers(t: Tree, id: string): Map<string, TreeNode> {
  const top = pathTo(t, id)[0];
  const out = new Map<string, TreeNode>();
  if (!top) return out;
  const ids = under(t, top.id);
  for (const n of t) {
    const num = ids.has(n.id) ? leadNumber(n.title) : "";
    if (num && !out.has(num)) out.set(num, n);
  }
  return out;
}

/** A note as lines and links. Arrows at the start of a line are dropped; links to branches that exist leave the words. */
export function flowNote(note: string, numbers: Map<string, TreeNode>, self = ""): FlowNote {
  const lines: FlowLine[] = [];
  const jumps: FlowJump[] = [];
  for (const raw of note.split("\n")) {
    let text = raw.replace(JUMP, (all: string, list: string) => {
      const found = [...list.matchAll(new RegExp(NUMBER, "g"))].map((m) => numbers.get(m[0]));
      if (found.some((n) => !n)) return all;
      for (const n of found) if (n && n.id !== self && !jumps.some((j) => j.id === n.id)) jumps.push({ id: n.id, title: n.title });
      return "";
    });
    const lead = new RegExp(`^\\s*${ARROW}\\s*`).test(text);
    text = text.replace(new RegExp(`^\\s*${ARROW}\\s*`), "").replace(new RegExp(`\\s*${ARROW}\\s*`, "g"), " → ").replace(/\s+/g, " ").trim();
    if (text) lines.push({ text, lead });
  }
  return { lines, jumps };
}

/** What's under a branch, all the way down: each branch as a box with its own under it. */
export function flowSteps(t: Tree, id: string): FlowStep[] {
  const numbers = flowNumbers(t, id);
  const step = (n: TreeNode): FlowStep => ({ id: n.id, title: n.title, icon: n.icon, mark: n.mark, ...flowNote(n.note, numbers, n.id), steps: childrenOf(t, n.id).map(step) });
  return childrenOf(t, id).map(step);
}

/** A branch's name without the number it starts with ("You grabbed him" from "2.1 You grabbed him"). */
export const plainTitle = (title: string): string => {
  const n = leadNumber(title);
  return n ? title.slice(title.indexOf(n) + n.length).replace(/^[\s.:)\-]+/, "") || title : title;
};

/**
 * A note's lines sorted for the boxes: `know` is what comes before the first answer (about the situation itself),
 * `answers` is each answer with the details under it. A note with no answer is all `know`.
 */
export function flowParts(lines: FlowLine[]): { know: FlowLine[]; answers: FlowLine[][] } {
  const know: FlowLine[] = [];
  const answers: FlowLine[][] = [];
  for (const l of lines) {
    if (l.lead) answers.push([l]);
    else if (answers.length) answers[answers.length - 1].push(l);
    else know.push(l);
  }
  return { know, answers };
}

// ---- A branch on the board as a branching picture (round 1588, Matthew: "The board may be better for a visual for
// branches"): the branch in the middle, each branch under it a box on an arrow, and its first answer in chalk beside
// the box. The board's arrows are straight, so the boxes stand far enough from the middle that no arrow crosses a box. ----

/** The most branches the picture holds: seven a side. */
export const FLOW_BOARD = 14;
const clip = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Whether a branch reads as a flow: something under it has an answer (or a link) in its notes. */
export function hasFlow(t: Tree, id: string): boolean {
  const numbers = flowNumbers(t, id);
  return childrenOf(t, id).some((n) => {
    const note = flowNote(n.note, numbers, n.id);
    return note.jumps.length > 0 || note.lines.some((l) => l.lead);
  });
}

/**
 * The board with a branch drawn as a branching picture, or null when the branch isn't there or the board hasn't
 * room. Up to seven branches fan out to the right; more than that fan out to both sides.
 */
export function flowOnBoard(b: Board, t: Tree, id: string): Board | null {
  const top = t.find((n) => n.id === id);
  if (!top) return null;
  const numbers = flowNumbers(t, id);
  const rows = childrenOf(t, id).slice(0, FLOW_BOARD).map((n) => {
    const note = flowNote(n.note, numbers, n.id);
    const first = flowParts(note.lines).answers[0]?.[0].text ?? (note.jumps[0] ? `→ ${plainTitle(note.jumps[0].title)}` : "");
    return { when: clip(n.title, 48), does: clip(first, 80) };
  });
  const answers = rows.filter((r) => r.does).length;
  if (b.items.length + 1 + rows.length + answers > BOARD.items || b.links.length + rows.length + answers > BOARD.links) return null;
  const two = rows.length > FLOW_BOARD / 2;
  const [PITCH, BOX, ROOT, CY] = [214, 260, 300, BOARD.h / 2];
  const boxH = shapeHeight({ w: BOX, s: "rect" });
  // Where things stand: the middle shape, then for each side the box column and the chalk column beside it.
  const rootX = two ? (BOARD.w - ROOT) / 2 : 30;
  const sides = two
    ? [{ list: rows.slice(0, Math.ceil(rows.length / 2)), box: 500, text: 20, w: 460 }, { list: rows.slice(Math.ceil(rows.length / 2)), box: 1640, text: 1920, w: 460 }]
    : [{ list: rows, box: 620, text: 920, w: BOARD.maxW }];
  const root: BoardItem = { id: boardId(), k: "shape", s: "oval", w: ROOT, c: 1, text: clip(plainTitle(top.title), 60), x: rootX, y: Math.round(CY - shapeHeight({ w: ROOT, s: "oval" }) / 2) };
  const items: BoardItem[] = [root];
  const links: Link[] = [];
  for (const side of sides) {
    side.list.forEach((r, i) => {
      const cy = CY + (i - (side.list.length - 1) / 2) * PITCH;
      const box: BoardItem = { id: boardId(), k: "shape", s: "rect", w: BOX, c: 6, text: r.when, x: side.box, y: Math.round(cy - boxH / 2) };
      items.push(box);
      links.push({ id: boardId(), a: root.id, b: box.id, c: 6 });
      if (!r.does) return;
      // Chalk words are 34 high and about 19 wide a letter; start them so they sit level with the box.
      const lines = Math.ceil(r.does.length / Math.floor(side.w / 19));
      const text: BoardItem = { id: boardId(), k: "text", w: side.w, c: 4, text: r.does, x: side.text, y: Math.max(0, Math.round(cy - (lines * 41) / 2)) };
      items.push(text);
      links.push({ id: boardId(), a: box.id, b: text.id, c: 4 });
    });
  }
  const next: Board = { ...b, items: [...b.items, ...items], links: [...b.links, ...links] };
  return boardFull(next) ? null : next;
}
