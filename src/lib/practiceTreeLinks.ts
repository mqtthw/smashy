// Where the practice tree meets the rest of the plan (round 1365): the branches marked "Now" for the Today tab, and a
// routine made from a branch. Apart from lib/practiceTree.ts because that file is part of the practice doc itself.
import { cleanRoutine, LIMITS, newId, type PracticeDoc, type Routine } from "./practice";
import { childrenOf, patchNode, pathTo, type Tree, type TreeNode } from "./practiceTree";

/** The branches the player marked Now, each with the path down to it (top branch first). */
export const nowBranches = (t: Tree): TreeNode[][] => t.filter((n) => n.mark === 1).map((n) => pathTo(t, n.id));

/** What a routine made from this branch would be called: "Fox: Punish". */
export function branchRoutineName(t: Tree, id: string): string {
  const path = pathTo(t, id);
  const last = path[path.length - 1];
  return (path.length > 1 ? `${path[0].title}: ${last.title}` : (last?.title ?? "")).slice(0, LIMITS.name);
}

/**
 * A routine made from a branch: one block of `minutes` for each branch directly under it (or one for the branch
 * itself when there's nothing under it), named after it and linked to it. Null when the routines are full.
 */
export function routineFromBranch(d: PracticeDoc, id: string, minutes = 5): { doc: PracticeDoc; routine: Routine } | null {
  const node = d.tree.find((n) => n.id === id);
  if (!node || d.routines.length >= LIMITS.routines) return null;
  const kids = childrenOf(d.tree, id);
  const routine = cleanRoutine({
    id: newId(),
    name: branchRoutineName(d.tree, id),
    blocks: (kids.length ? kids : [node]).slice(0, LIMITS.blocks).map((n) => ({ id: newId(), title: n.title, minutes, note: n.note.split("\n")[0], link: "", count: false })),
  });
  if (!routine) return null;
  return { doc: { ...d, routines: [...d.routines, routine], tree: patchNode(d.tree, id, { routine: routine.id }) }, routine };
}
