// The practice tree (round 1359, Matthew: "let users create navigable trees; if someone co-mains different
// characters they should be able to click on a character and expand a tree of areas such as neutral, punish,
// recovery"). A player's own outline: characters (or anything) at the top, areas under them, and as many levels of
// their own notes under those as they like. Kept in the practice doc as a flat list: each branch names its parent
// ("" for the top), and brothers and sisters are in list order.
import { CHARACTERS } from "./characters";
import type { GameKey } from "./games";
import type { MessageKey } from "./i18n/core";
import { MAP_CHALK, packJson, skillMap, stickerIcon, unpackJson, type Board } from "./practiceBoard";

// Round 1584 (Matthew: "I need structure and written out gameplans with specifics for every character and playstyle
// with every option covered"): room for whole matchup gameplans. A full one is about 150 branches and 28,000
// characters, so the tree holds several, and one link can carry a whole character.
export const TREE = { nodes: 800, depth: 6, title: 60, note: 600, chars: 120000, share: 300 } as const;

/** The player's own mark on a branch: nothing, working on it now, later, or comfortable. Never set by Smashy. */
export type Mark = 0 | 1 | 2 | 3;
/** `icon`: a character's stock icon as the board's stickers name it ("melee/fox"), or "". */
/** `routine`: the id of one of the player's routines to run for this branch, or "". */
export type TreeNode = { id: string; parent: string; title: string; note: string; icon: string; mark: Mark; routine: string };
export type Tree = TreeNode[];

/** The areas a new character starts with. The player renames, removes and adds to them freely. */
export const AREAS: MessageKey[] = ["practice.tree.area.neutral", "practice.tree.area.punish", "practice.tree.area.recovery", "practice.tree.area.edgeguard", "practice.tree.area.defense", "practice.tree.area.matchups"];
/** More ideas offered under a branch, after the ones above. */
export const MORE_AREAS: MessageKey[] = ["practice.tree.area.movement", "practice.tree.area.combos", "practice.tree.area.kills", "practice.tree.area.ledge", "practice.tree.area.habits"];

export const treeId = (): string => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).slice(0, 36);
const text = (v: unknown, max: number, lines = false): string => (typeof v === "string" ? v.replace(lines ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g : /[\u0000-\u001f]/g, lines ? "" : " ").trim().slice(0, max) : "");
const size = (n: TreeNode): number => n.title.length + n.note.length + n.icon.length + 90;
export const treeSize = (t: Tree): number => t.reduce((a, n) => a + size(n), 0);

export const childrenOf = (t: Tree, id: string): TreeNode[] => t.filter((n) => n.parent === id);
/** The branch and everything above it, top first. */
export function pathTo(t: Tree, id: string): TreeNode[] {
  const by = new Map(t.map((n) => [n.id, n]));
  const out: TreeNode[] = [];
  for (let n = by.get(id); n && out.length <= TREE.depth; n = by.get(n.parent)) out.unshift(n);
  return out;
}
/** The ids of everything under a branch (not the branch itself). */
export function under(t: Tree, id: string): Set<string> {
  const out = new Set<string>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of t) if (!out.has(n.id) && (n.parent === id || out.has(n.parent))) grew = out.add(n.id) && true;
  }
  return out;
}
/** How many levels a branch has under it, itself included. */
function height(t: Tree, id: string): number {
  return 1 + Math.max(0, ...childrenOf(t, id).map((c) => height(t, c.id)));
}

/** A tree from anywhere (the database, a backup, a link) made safe: real parents, no loops, inside the limits. */
export function cleanTree(v: unknown, routines?: Set<string>): Tree {
  const seen = new Set<string>();
  const nodes: TreeNode[] = [];
  for (const raw of Array.isArray(v) ? v : []) {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const title = text(o.title, TREE.title);
    if (!title || typeof o.id !== "string" || !/^[A-Za-z0-9-]{4,36}$/.test(o.id) || seen.has(o.id)) continue;
    seen.add(o.id);
    const icon = typeof o.icon === "string" && stickerIcon(o.icon) ? o.icon : "";
    nodes.push({ id: o.id, parent: typeof o.parent === "string" ? o.parent : "", title, note: text(o.note, TREE.note, true), icon, mark: o.mark === 1 || o.mark === 2 || o.mark === 3 ? o.mark : 0, routine: typeof o.routine === "string" && /^[A-Za-z0-9-]{4,36}$/.test(o.routine) && (!routines || routines.has(o.routine)) ? o.routine : "" });
  }
  // Depth from the top; a branch whose parent is missing, too deep or part of a loop goes, with what's under it.
  const by = new Map(nodes.map((n) => [n.id, n]));
  const depth = new Map<string, number>();
  const depthOf = (n: TreeNode, trail: Set<string>): number => {
    const known = depth.get(n.id);
    if (known !== undefined) return known;
    let d = 0;
    if (n.parent) {
      const p = by.get(n.parent);
      d = !p || trail.has(n.id) ? 0 : depthOf(p, new Set(trail).add(n.id));
      d = d ? d + 1 : 0;
    } else d = 1;
    if (d > TREE.depth) d = 0;
    depth.set(n.id, d);
    return d;
  };
  const out: TreeNode[] = [];
  let chars = 0;
  const kept = new Set<string>();
  // Parents can come after their children in the list, so keep going until nothing more fits.
  const ok = nodes.filter((n) => depthOf(n, new Set()) > 0).sort((a, b) => depth.get(a.id)! - depth.get(b.id)!);
  for (const n of ok) {
    if (out.length >= TREE.nodes || chars + size(n) > TREE.chars) break;
    if (n.parent && !kept.has(n.parent)) continue;
    kept.add(n.id);
    chars += size(n);
    out.push(n);
  }
  // Back in the order they came in.
  return nodes.filter((n) => kept.has(n.id));
}

/** Whether `count` more branches of about `chars` letters fit. */
export const treeRoom = (t: Tree, count = 1, chars = 0): boolean => t.length + count <= TREE.nodes && treeSize(t) + chars + count * 90 <= TREE.chars;

/** A new branch at the end of its parent's. Null when it has no words, the tree is full or the parent is too deep. */
export function addNode(t: Tree, parent: string, n: { title: string; note?: string; icon?: string }): { tree: Tree; id: string } | null {
  const title = text(n.title, TREE.title);
  const note = text(n.note, TREE.note, true);
  if (!title || !treeRoom(t, 1, title.length + note.length)) return null;
  if (parent && (!t.some((x) => x.id === parent) || pathTo(t, parent).length >= TREE.depth)) return null;
  const id = treeId();
  const node: TreeNode = { id, parent, title, note, icon: n.icon && stickerIcon(n.icon) ? n.icon : "", mark: 0, routine: "" };
  // After the parent's last descendant, so the list reads top to bottom like the tree.
  const inside = under(t, parent);
  let at = parent ? t.findIndex((x) => x.id === parent) + 1 : t.length;
  t.forEach((x, i) => {
    if (parent && inside.has(x.id)) at = i + 1;
  });
  return { tree: [...t.slice(0, at), node, ...t.slice(at)], id };
}

export const characterName = (icon: string): string | null => {
  const [game, key] = icon.split("/");
  return CHARACTERS[game as GameKey]?.find((c) => c.key === key)?.name ?? null;
};
/** A character with its starting areas under it (under `parent`, or at the top). Null when it doesn't fit. */
export function addCharacter(t: Tree, parent: string, game: GameKey, key: string, areas: string[]): { tree: Tree; id: string } | null {
  const who = CHARACTERS[game]?.find((c) => c.key === key);
  if (!who || !treeRoom(t, 1 + areas.length, who.name.length + areas.join("").length)) return null;
  const top = addNode(t, parent, { title: who.name, icon: `${game}/${key}` });
  if (!top) return null;
  let tree = top.tree;
  // Areas only where there is room for something under them.
  if (pathTo(tree, top.id).length < TREE.depth - 1) for (const a of areas) tree = addNode(tree, top.id, { title: a })?.tree ?? tree;
  return { tree, id: top.id };
}

export const patchNode = (t: Tree, id: string, change: Partial<Pick<TreeNode, "title" | "note" | "mark" | "icon" | "routine">>): Tree =>
  t.map((n) => {
    if (n.id !== id) return n;
    const title = change.title === undefined ? n.title : text(change.title, TREE.title) || n.title;
    return { ...n, ...change, title, note: change.note === undefined ? n.note : text(change.note, TREE.note, true) };
  });
/** Takes a branch away with everything under it. */
export function removeNode(t: Tree, id: string): Tree {
  const gone = under(t, id).add(id);
  return t.filter((n) => !gone.has(n.id));
}
/** The tree rebuilt so each parent is followed by its branches, with `order` choosing among brothers and sisters. */
function relist(t: Tree): Tree {
  const out: TreeNode[] = [];
  const walk = (parent: string) => {
    for (const n of t.filter((x) => x.parent === parent)) {
      out.push(n);
      walk(n.id);
    }
  };
  walk("");
  return out;
}
/** Moves a branch up (-1) or down (1) among its brothers and sisters. */
export function moveNode(t: Tree, id: string, dir: -1 | 1): Tree {
  const me = t.find((n) => n.id === id);
  if (!me) return t;
  const sibs = childrenOf(t, me.parent);
  const other = sibs[sibs.indexOf(me) + dir];
  if (!other) return t;
  const [i, j] = [t.indexOf(me), t.indexOf(other)];
  const next = [...t];
  [next[i], next[j]] = [other, me];
  return relist(next);
}
/** Puts a branch under another one ("" for the top), at the end. The same tree when that can't be done. */
export function moveUnder(t: Tree, id: string, parent: string): Tree {
  const me = t.find((n) => n.id === id);
  if (!me || me.parent === parent || parent === id || under(t, id).has(parent)) return t;
  if (parent && !t.some((n) => n.id === parent)) return t;
  if ((parent ? pathTo(t, parent).length : 0) + height(t, id) > TREE.depth) return t;
  return relist([...t.filter((n) => n.id !== id), { ...me, parent }]);
}
/**
 * Puts a branch under `parent` ("" for the top) just before `before` (one of the branches there), or at the end.
 * This is what dragging does. The same tree when that can't be done.
 */
export function placeNode(t: Tree, id: string, parent: string, before: string | null): Tree {
  const me = t.find((n) => n.id === id);
  if (!me || parent === id || before === id || under(t, id).has(parent)) return t;
  if (parent && !t.some((n) => n.id === parent)) return t;
  if ((parent ? pathTo(t, parent).length : 0) + height(t, id) > TREE.depth) return t;
  const rest = t.filter((n) => n.id !== id);
  const at = before ? rest.findIndex((n) => n.id === before && n.parent === parent) : -1;
  const moved = { ...me, parent };
  const next = relist(at >= 0 ? [...rest.slice(0, at), moved, ...rest.slice(at)] : [...rest, moved]);
  return next.every((n, i) => n.id === t[i].id && n.parent === t[i].parent) ? t : next;
}
/** One level in: under the branch just above it. */
export function indent(t: Tree, id: string): Tree {
  const me = t.find((n) => n.id === id);
  const sibs = me ? childrenOf(t, me.parent) : [];
  const before = me ? sibs[sibs.indexOf(me) - 1] : undefined;
  return before ? moveUnder(t, id, before.id) : t;
}
/** One level out: next to its parent. */
export function outdent(t: Tree, id: string): Tree {
  const me = t.find((n) => n.id === id);
  const parent = me ? t.find((n) => n.id === me.parent) : undefined;
  return parent ? moveUnder(t, id, parent.parent) : t;
}

/** The branches to show for a search: the ones whose words match, and everything above them. Null for no search. */
export function findIn(t: Tree, query: string): Set<string> | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const out = new Set<string>();
  for (const n of t) if (`${n.title}\n${n.note}`.toLowerCase().includes(q)) for (const p of pathTo(t, n.id)) out.add(p.id);
  return out;
}
/** How many branches under this one carry each mark. */
export function markCounts(t: Tree, id: string): [number, number, number] {
  const ids = under(t, id);
  const count = (m: Mark) => t.filter((n) => ids.has(n.id) && n.mark === m).length;
  return [count(1), count(2), count(3)];
}

// ---- A branch as a link ("#t=…"): for a co-main, a student or a coach. Nothing is stored by Smashy. ----

/** A branch with what's under it, ready to travel: the first is the branch, `parent` is a place in the list (-1 for none). Marks stay home. */
export type SharedBranch = { title: string; note: string; icon: string; parent: number }[];
export function branchToShare(t: Tree, id: string): SharedBranch | null {
  const top = t.find((n) => n.id === id);
  if (!top) return null;
  const ids = under(t, id);
  const list = [top, ...relist(t).filter((n) => ids.has(n.id))].slice(0, TREE.share);
  return list.map((n, i) => ({ title: n.title, note: n.note, icon: n.icon, parent: i ? list.findIndex((x) => x.id === n.parent) : -1 })).filter((n, i) => !i || n.parent >= 0);
}
export const encodeBranch = (b: SharedBranch): Promise<string | null> => packJson(b.map((n) => [n.title, n.note, n.icon, n.parent]));
export async function decodeBranch(code: string): Promise<SharedBranch | null> {
  const raw = await unpackJson(code);
  if (!Array.isArray(raw)) return null;
  const made = cleanTree(raw.slice(0, TREE.share).map((r, i) => (Array.isArray(r) ? { id: `shared-${i}`, parent: i && Number.isInteger(r[3]) && r[3] >= 0 && r[3] < i ? `shared-${r[3]}` : i ? "-" : "", title: r[0], note: r[1], icon: r[2] } : null)));
  if (!made.length || made[0].id !== "shared-0") return null;
  return made.map((n) => ({ title: n.title, note: n.note, icon: n.icon, parent: made.findIndex((x) => x.id === n.parent) }));
}
/** Adds a shared branch at the top of the tree as the player's own copy. Null when it doesn't fit. */
export function addBranch(t: Tree, b: SharedBranch): { tree: Tree; id: string } | null {
  if (!b.length || !treeRoom(t, b.length, b.reduce((a, n) => a + n.title.length + n.note.length, 0))) return null;
  const ids = b.map(() => treeId());
  const nodes: TreeNode[] = b.map((n, i) => ({ id: ids[i], parent: i && n.parent >= 0 ? ids[n.parent] : "", title: n.title, note: n.note, icon: n.icon, mark: 0, routine: "" }));
  const tree = cleanTree([...t, ...nodes]);
  return tree.length === t.length + nodes.length ? { tree, id: ids[0] } : null;
}

// ---- A branch on the board: itself in the middle, what's directly under it around it, colored by the player's marks. ----

const MARK_CHALK = [0, MAP_CHALK.now, MAP_CHALK.later, MAP_CHALK.ok] as const;
/** The most branches that fit around the middle. */
export const BOARD_BRANCHES = 10;
/** Where a branch's picture would cover the least of what is already on the board: one of its four quarters, top left first. */
export function quietSpot(b: Board): [number, number] {
  const spots: [number, number][] = [[605, 440], [1795, 440], [605, 1190], [1795, 1190]];
  // A picture reaches 440 above its middle (the legend) and 290 below.
  const covered = ([cx, cy]: [number, number]) => b.items.filter((x) => Math.abs(x.x + x.w / 2 - cx) < 600 && Math.abs(x.y + 40 - (cy - 75)) < 375).length;
  return spots.reduce((best, spot) => (covered(spot) < covered(best) ? spot : best));
}
/** The board with a branch drawn on it (around a point, or wherever is quietest), or null when the board hasn't room. */
export function branchOnBoard(b: Board, t: Tree, id: string, legend: [string, string, string], at: [number, number] = quietSpot(b)): Board | null {
  const top = t.find((n) => n.id === id);
  if (!top) return null;
  return skillMap(b, { middle: top.title, areas: childrenOf(t, id).map((n) => ({ text: n.title, c: MARK_CHALK[n.mark] })), legend, icon: top.icon, compact: true }, at);
}
