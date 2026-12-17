// The practice tree (lib/practiceTree.ts): building, moving, cleaning and sharing a player's outline.
import { describe, expect, it } from "vitest";
import { cleanDoc } from "@/lib/practice";
import { BOARD, cleanBoard, MAP_CHALK, shapeHeight } from "@/lib/practiceBoard";
import { addBranch, addCharacter, addNode, branchOnBoard, placeNode, branchToShare, childrenOf, cleanTree, decodeBranch, encodeBranch, findIn, indent, markCounts, moveNode, moveUnder, outdent, patchNode, pathTo, removeNode, TREE, under, type Tree } from "@/lib/practiceTree";

const AREAS = ["Neutral", "Punish", "Recovery"];
const titles = (t: Tree, parent = "") => childrenOf(t, parent).map((n) => n.title);
/** Fox and Marth with areas, and two notes under Fox's Punish. */
function sample() {
  let t: Tree = [];
  const fox = addCharacter(t, "", "melee", "fox", AREAS)!;
  t = fox.tree;
  const marth = addCharacter(t, "", "melee", "marth", AREAS)!;
  t = marth.tree;
  const punish = childrenOf(t, fox.id)[1];
  const a = addNode(t, punish.id, { title: "Up throw up air", note: "Watch their DI first" })!;
  t = a.tree;
  const b = addNode(t, punish.id, { title: "Tech chase on reaction" })!;
  return { t: b.tree, fox: fox.id, marth: marth.id, punish: punish.id, a: a.id, b: b.id };
}

describe("building a tree", () => {
  it("adds a character with its icon and areas, and notes as deep as the player likes", () => {
    const s = sample();
    expect(titles(s.t)).toEqual(["Fox", "Marth"]);
    expect(s.t.find((n) => n.id === s.fox)!.icon).toBe("melee/fox");
    expect(titles(s.t, s.fox)).toEqual(AREAS);
    expect(titles(s.t, s.punish)).toEqual(["Up throw up air", "Tech chase on reaction"]);
    expect(pathTo(s.t, s.a).map((n) => n.title)).toEqual(["Fox", "Punish", "Up throw up air"]);
    expect(under(s.t, s.fox).size).toBe(5);
    // What the functions make is what the cleaner keeps, in the doc too.
    expect(cleanTree(JSON.parse(JSON.stringify(s.t)))).toEqual(s.t);
    expect(cleanDoc({ tree: s.t }).tree).toEqual(s.t);
    expect(cleanDoc({}).tree).toEqual([]);
  });
  it("says no to empty words, unknown characters, a missing parent and going too deep", () => {
    const s = sample();
    expect(addNode(s.t, s.fox, { title: "   " })).toBeNull();
    expect(addNode(s.t, "nope-1234", { title: "x" })).toBeNull();
    expect(addCharacter(s.t, "", "melee", "not-a-character", AREAS)).toBeNull();
    let t = s.t;
    let at = s.a;
    for (let d = 3; d < TREE.depth; d++) {
      const n = addNode(t, at, { title: `level ${d + 1}` })!;
      t = n.tree;
      at = n.id;
    }
    expect(pathTo(t, at)).toHaveLength(TREE.depth);
    expect(addNode(t, at, { title: "too deep" })).toBeNull();
  });
  it("stops at the limits", () => {
    let t: Tree = [];
    for (let i = 0; i < TREE.nodes + 5; i++) t = addNode(t, "", { title: `Branch ${i}` })?.tree ?? t;
    expect(t.length).toBeLessThanOrEqual(TREE.nodes);
    expect(JSON.stringify(t).length).toBeLessThan(250000); // well inside the plan's 500,000 bytes in the database
    expect(addNode(t, "", { title: "one more" })).toBeNull();
  });
});

describe("changing a tree", () => {
  it("renames, notes and marks a branch; an empty name keeps the old one", () => {
    const s = sample();
    const t = patchNode(patchNode(s.t, s.a, { title: "  ", note: "line one\nline two", mark: 1 }), s.b, { title: "Tech chase", mark: 3 });
    expect(t.find((n) => n.id === s.a)).toMatchObject({ title: "Up throw up air", note: "line one\nline two", mark: 1 });
    expect(t.find((n) => n.id === s.b)!.title).toBe("Tech chase");
    expect(markCounts(t, s.fox)).toEqual([1, 0, 1]);
    expect(markCounts(t, s.marth)).toEqual([0, 0, 0]);
  });
  it("removes a branch with everything under it and nothing else", () => {
    const s = sample();
    const t = removeNode(s.t, s.fox);
    expect(titles(t)).toEqual(["Marth"]);
    expect(t).toHaveLength(4);
  });
  it("moves a branch up and down, in and out, and under another, keeping what's under it", () => {
    const s = sample();
    expect(titles(moveNode(s.t, s.b, -1), s.punish)).toEqual(["Tech chase on reaction", "Up throw up air"]);
    expect(moveNode(s.t, s.a, -1)).toEqual(s.t);
    expect(titles(moveNode(s.t, s.fox, 1))).toEqual(["Marth", "Fox"]);
    const inside = indent(s.t, s.b);
    expect(pathTo(inside, s.b).map((n) => n.title)).toEqual(["Fox", "Punish", "Up throw up air", "Tech chase on reaction"]);
    expect(outdent(inside, s.b).find((n) => n.id === s.b)!.parent).toBe(s.punish);
    const moved = moveUnder(s.t, s.punish, s.marth);
    expect(titles(moved, s.marth)).toEqual([...AREAS, "Punish"]);
    expect(titles(moved, s.punish)).toHaveLength(2);
    // Not under itself or its own branches.
    expect(moveUnder(s.t, s.fox, s.a)).toEqual(s.t);
    expect(moveUnder(s.t, s.fox, s.fox)).toEqual(s.t);
    for (const t of [inside, moved, moveNode(s.t, s.fox, 1)]) expect(cleanTree(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });
  it("finds branches by their words or notes, with what's above them", () => {
    const s = sample();
    const hit = findIn(s.t, "their di")!;
    expect([...hit].map((id) => s.t.find((n) => n.id === id)!.title)).toEqual(["Fox", "Punish", "Up throw up air"]);
    expect(findIn(s.t, "  ")).toBeNull();
    expect(findIn(s.t, "zzz")!.size).toBe(0);
  });
});

describe("a tree from outside", () => {
  it("drops loops, orphans, repeats, bad icons and what's too deep", () => {
    const t = cleanTree([
      { id: "top-1", parent: "", title: "Fox", icon: "melee/fox", mark: 2 },
      { id: "kid-1", parent: "top-1", title: "Neutral", icon: "javascript:alert(1)", mark: 9 },
      { id: "kid-1", parent: "top-1", title: "Repeat" },
      { id: "orph-1", parent: "gone-1", title: "Orphan" },
      { id: "loop-a", parent: "loop-b", title: "A" },
      { id: "loop-b", parent: "loop-a", title: "B" },
      { id: "self-1", parent: "self-1", title: "Self" },
      { id: "no title", parent: "", title: "x" },
      { id: "blank-1", parent: "", title: "  " },
      "junk",
      null,
    ]);
    expect(t.map((n) => n.title)).toEqual(["Fox", "Neutral"]);
    expect(t[1]).toMatchObject({ icon: "", mark: 0 });
    expect(t[0].mark).toBe(2);
    const deep = Array.from({ length: TREE.depth + 3 }, (_, i) => ({ id: `deep-${i}`, parent: i ? `deep-${i - 1}` : "", title: `L${i}` }));
    expect(cleanTree(deep)).toHaveLength(TREE.depth);
    expect(cleanTree("nonsense")).toEqual([]);
  });
});

describe("sharing a branch", () => {
  it("travels through a link without the marks and lands as the player's own copy", async () => {
    const s = sample();
    const marked = patchNode(s.t, s.a, { mark: 1 });
    const b = branchToShare(marked, s.fox)!;
    expect(b.map((n) => n.title)).toEqual(["Fox", "Neutral", "Punish", "Up throw up air", "Tech chase on reaction", "Recovery"]);
    const code = (await encodeBranch(b))!;
    expect(code.length).toBeLessThan(400);
    const back = (await decodeBranch(code))!;
    expect(back).toEqual(b);
    const mine = addBranch(addNode([], "", { title: "My own" })!.tree, back)!;
    expect(titles(mine.tree)).toEqual(["My own", "Fox"]);
    expect(titles(mine.tree, mine.id)).toEqual(AREAS);
    expect(mine.tree.every((n) => n.mark === 0)).toBe(true);
    expect(mine.tree.find((n) => n.id === mine.id)!.icon).toBe("melee/fox");
    expect(cleanTree(JSON.parse(JSON.stringify(mine.tree)))).toEqual(mine.tree);
  });
  it("gives nothing for a broken link, and doesn't add what doesn't fit", async () => {
    const s = sample();
    const code = (await encodeBranch(branchToShare(s.t, s.fox)!))!;
    expect(await decodeBranch(code.slice(0, 30))).toBeNull();
    expect(await decodeBranch("not a link")).toBeNull();
    let full: Tree = [];
    for (let i = 0; i < TREE.nodes - 2; i++) full = addNode(full, "", { title: `B${i}` })?.tree ?? full;
    expect(addBranch(full, branchToShare(s.t, s.fox)!)).toBeNull();
  });
});

describe("room for whole gameplans (round 1584)", () => {
  // One matchup written out in full: a character, 5 parts, 6 situations each, 4 options under each with a long note.
  const gameplan = () => {
    const list: { id: string; parent: string; title: string; note: string }[] = [{ id: "plan", parent: "", title: "Falco gameplan", note: "" }];
    for (let p = 0; p < 5; p++) {
      list.push({ id: `part-${p}`, parent: "plan", title: `Part ${p}`, note: "" });
      for (let s = 0; s < 6; s++) {
        list.push({ id: `sit-${p}-${s}`, parent: `part-${p}`, title: `${p}.${s} He is on your shield`, note: "" });
        for (let o = 0; o < 4; o++) list.push({ id: `opt-${p}-${s}-${o}`, parent: `sit-${p}-${s}`, title: `HE: option ${o}`, note: "-> shine out of shield, then grab. ".repeat(5) });
      }
    }
    return list;
  };
  it("keeps three full gameplans in one tree", () => {
    const three = [0, 1, 2].flatMap((n) => gameplan().map((x) => ({ ...x, id: `${n}-${x.id}`, parent: x.parent && `${n}-${x.parent}` })));
    expect(three.length).toBeGreaterThan(450);
    expect(cleanTree(three)).toHaveLength(three.length);
  });
  it("carries a whole gameplan in one link, and adds all of it", async () => {
    const t = cleanTree(gameplan());
    const shared = branchToShare(t, "plan")!;
    expect(shared).toHaveLength(t.length);
    const code = (await encodeBranch(shared))!;
    expect(code.length).toBeLessThan(40000);
    const back = (await decodeBranch(code))!;
    expect(back).toHaveLength(t.length);
    expect(addBranch([], back)!.tree).toHaveLength(t.length);
  });
});

describe("dragging, routines and the board", () => {
  it("places a branch before another, at the end of another's, or at the top", () => {
    const s = sample();
    const [neutral, , recovery] = childrenOf(s.t, s.fox);
    // Recovery dragged above Neutral.
    expect(titles(placeNode(s.t, recovery.id, s.fox, neutral.id), s.fox)).toEqual(["Recovery", "Neutral", "Punish"]);
    // A note dragged onto Marth, then to the top of the tree before Fox.
    const onMarth = placeNode(s.t, s.a, s.marth, null);
    expect(titles(onMarth, s.marth)).toEqual([...AREAS, "Up throw up air"]);
    expect(titles(placeNode(s.t, s.a, "", s.fox))).toEqual(["Up throw up air", "Fox", "Marth"]);
    // Punish keeps its branches when it moves.
    const moved = placeNode(s.t, s.punish, s.marth, childrenOf(s.t, s.marth)[0].id);
    expect(titles(moved, s.marth)[0]).toBe("Punish");
    expect(titles(moved, s.punish)).toHaveLength(2);
    // Nothing happens for: where it already is, onto itself, into its own branches, a missing place.
    expect(placeNode(s.t, s.a, s.punish, s.b)).toBe(s.t);
    expect(placeNode(s.t, s.fox, s.fox, null)).toBe(s.t);
    expect(placeNode(s.t, s.fox, s.a, null)).toBe(s.t);
    expect(placeNode(s.t, s.a, "nope-1234", null)).toBe(s.t);
    for (const t of [onMarth, moved]) expect(cleanTree(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });
  it("won't place a branch where it would go too deep", () => {
    let t: Tree = [];
    let at = "";
    for (let d = 0; d < TREE.depth; d++) {
      const n = addNode(t, at, { title: `L${d}` })!;
      t = n.tree;
      at = n.id;
    }
    const other = addNode(t, "", { title: "Other" })!;
    const kid = addNode(other.tree, other.id, { title: "Kid" })!;
    expect(placeNode(kid.tree, other.id, at, null)).toBe(kid.tree);
    expect(placeNode(kid.tree, other.id, pathTo(t, at)[TREE.depth - 2].id, null)).toBe(kid.tree);
    expect(placeNode(kid.tree, other.id, pathTo(t, at)[TREE.depth - 3].id, null)).not.toBe(kid.tree);
  });
  it("keeps a branch's routine only while that routine exists", () => {
    const s = sample();
    const routine = { id: "rout-1", name: "Punish drills", blocks: [{ id: "blk-1", title: "Up throw up air", minutes: 5 }] };
    const linked = patchNode(s.t, s.punish, { routine: "rout-1" });
    expect(cleanDoc({ routines: [routine], tree: linked }).tree.find((n) => n.id === s.punish)!.routine).toBe("rout-1");
    expect(cleanDoc({ routines: [], tree: linked }).tree.find((n) => n.id === s.punish)!.routine).toBe("");
    expect(branchToShare(linked, s.fox)!.every((n) => !("routine" in n))).toBe(true);
  });
  it("accepts a costume for a character's icon and nothing made up", () => {
    const s = sample();
    expect(cleanTree(patchNode(s.t, s.fox, { icon: "melee/fox/3" }))[0].icon).toBe("melee/fox/3");
    expect(cleanTree(patchNode(s.t, s.fox, { icon: "melee/fox/99" }))[0].icon).toBe("");
  });
  it("draws a branch on the board: itself, what's under it in the player's colors, the legend and the icon", () => {
    const s = sample();
    const t = patchNode(patchNode(s.t, s.punish, { mark: 1 }), childrenOf(s.t, s.fox)[2].id, { mark: 3 });
    const legend: [string, string, string] = ["Yellow: now", "Blue: later", "Green: comfortable"];
    const b = branchOnBoard(cleanBoard({}), t, s.fox, legend)!;
    const shapes = b.items.filter((x) => x.k === "shape");
    expect(shapes.map((x) => [x.text, x.c])).toEqual([["Fox", 0], ["Neutral", 0], ["Punish", MAP_CHALK.now], ["Recovery", MAP_CHALK.ok]]);
    expect(b.items.filter((x) => x.k === "sticker").map((x) => x.text)).toEqual(["melee/fox"]);
    expect(b.links).toHaveLength(3);
    expect(cleanBoard(JSON.parse(JSON.stringify(b)))).toEqual(b);
    // Four pictures, each with ten branches around it, fit on the board with nothing on top of anything else.
    let big: Tree = [];
    const tops = ["fox", "marth", "sheik", "falco"].map((key) => {
      const made = addCharacter(big, "", "melee", key, ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"])!;
      big = made.tree;
      return made.id;
    });
    let four = cleanBoard({});
    for (const id of tops) four = branchOnBoard(four, big, id, legend)!;
    expect(four.items.filter((x) => x.k === "sticker")).toHaveLength(4);
    const rects = four.items.map((x) => ({ x: x.x, y: x.y, w: x.k === "text" ? 280 : x.w, h: x.k === "shape" ? shapeHeight(x) : x.k === "sticker" ? 70 : 48 }));
    for (const r of rects) expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= BOARD.w && r.y + r.h <= BOARD.h, JSON.stringify(r)).toBe(true);
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const [p, q] = [rects[i], rects[j]];
        expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, `${four.items[i].text} / ${four.items[j].text}`).toBe(false);
      }
    expect(cleanBoard(JSON.parse(JSON.stringify(four)))).toEqual(four);
    // A branch with nothing under it is just itself; a full board says no.
    expect(branchOnBoard(cleanBoard({}), t, s.b, legend, [1200, 750])!.items.filter((x) => x.k === "shape")).toHaveLength(1);
    const full = cleanBoard({ items: Array.from({ length: BOARD.items - 3 }, (_, i) => ({ id: `note-${i}`, k: "note", x: 10 + i, y: 10, text: "x" })) });
    expect(branchOnBoard(full, t, s.fox, legend, [1200, 750])).toBeNull();
    expect(branchOnBoard(cleanBoard({}), t, "nope-1234", legend, [1200, 750])).toBeNull();
  });
});
