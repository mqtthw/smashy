// The tree's flow view (lib/practiceTreeFlow.ts): notes as answers and links, branches as boxes.
import { describe, expect, it } from "vitest";
import { BOARD, cleanBoard, linkLine, shapeHeight, type BoardItem } from "@/lib/practiceBoard";
import { addNode, type Tree } from "@/lib/practiceTree";
import { FLOW_BOARD, flowNote, flowNumbers, flowOnBoard, flowParts, flowSteps, hasFlow, leadNumber, plainTitle } from "@/lib/practiceTreeFlow";

/** A small gameplan: Falco > Neutral > 1.5 (two options), Falco > You hit him > 2.1 and 2.2; and a second top branch. */
function plan() {
  let t: Tree = [];
  const add = (parent: string, title: string, note = "") => {
    const made = addNode(t, parent, { title, note })!;
    t = made.tree;
    return made.id;
  };
  const falco = add("", "Falco gameplan");
  const neutral = add(falco, "Neutral");
  const shield = add(neutral, "1.5 He is on your shield", "Cue: the shine.");
  const dair = add(shield, "Rising dair at once", "-> Shine out of shield. -> 2.2\nIf you're slow, the dair hits you.");
  const laser = add(shield, "Delayed laser", "-> Grab him as he lands, or shine -> 2.1 or 2.2");
  const hit = add(falco, "You hit him");
  const grab = add(hit, "2.1 You grabbed him", "Always up throw -> up air at 40%+");
  const shine = add(hit, "2.2 Your shine hit");
  const marth = add("", "Marth gameplan");
  const other = add(marth, "2.1 You grabbed Marth");
  return { t, falco, neutral, shield, dair, laser, hit, grab, shine, marth, other };
}

describe("a branch's number", () => {
  it("is the dotted number its name starts with", () => {
    expect(leadNumber("2.1 You grabbed him")).toBe("2.1");
    expect(leadNumber("  1.5. He is on your shield")).toBe("1.5");
    expect(leadNumber("10.2.1: deep")).toBe("10.2.1");
  });
  it("is nothing for plain names, whole numbers and percents", () => {
    for (const title of ["Neutral", "3 stocks", "40% and up", "2.5% damage", "v1.02 notes", "1.5x speed"]) expect(leadNumber(title)).toBe("");
  });
  it("is looked up inside the same top branch only", () => {
    const p = plan();
    expect(flowNumbers(p.t, p.dair).get("2.1")?.id).toBe(p.grab);
    expect(flowNumbers(p.t, p.other).get("2.1")?.id).toBe(p.other);
    expect(flowNumbers(p.t, "nope").size).toBe(0);
  });
});

describe("a note in the flow", () => {
  const p = plan();
  const numbers = flowNumbers(p.t, p.falco);
  it("splits answers (lines that start with an arrow) from details, and takes the links out of the words", () => {
    const n = flowNote(p.t.find((x) => x.id === p.dair)!.note, numbers);
    expect(n.lines).toEqual([
      { text: "Shine out of shield.", lead: true },
      { text: "If you're slow, the dair hits you.", lead: false },
    ]);
    expect(n.jumps).toEqual([{ id: p.shine, title: "2.2 Your shine hit" }]);
  });
  it("takes several numbers after one arrow, each once", () => {
    const n = flowNote("-> Grab, or shine -> 2.1 or 2.2\n-> Or -> 2.1 / 2.2, 2.1", numbers);
    expect(n.lines.map((l) => l.text)).toEqual(["Grab, or shine", "Or"]);
    expect(n.jumps.map((j) => j.id)).toEqual([p.grab, p.shine]);
  });
  it("leaves alone numbers that aren't branches, percents, and an arrow inside a sentence", () => {
    const n = flowNote("Up throw -> up air at 40%+\n-> 9.9\n-> 2.1%\nShine => jump → grab", numbers);
    expect(n.lines).toEqual([
      { text: "Up throw → up air at 40%+", lead: false },
      { text: "9.9", lead: true },
      { text: "2.1%", lead: true },
      { text: "Shine → jump → grab", lead: false },
    ]);
    expect(n.jumps).toEqual([]);
  });
  it("doesn't link a branch to itself, and an empty note is empty", () => {
    expect(flowNote("-> again -> 2.1", numbers, p.grab)).toEqual({ lines: [{ text: "again", lead: true }], jumps: [] });
    expect(flowNote("", numbers)).toEqual({ lines: [], jumps: [] });
    expect(flowNote("-> 2.1", numbers)).toEqual({ lines: [], jumps: [{ id: p.grab, title: "2.1 You grabbed him" }] });
  });
});

describe("a branch as a flow", () => {
  it("gives what's under it, in order, all the way down", () => {
    const p = plan();
    const top = flowSteps(p.t, p.falco);
    expect(top.map((s) => s.title)).toEqual(["Neutral", "You hit him"]);
    const shield = top[0].steps[0];
    expect(shield.title).toBe("1.5 He is on your shield");
    expect(shield.lines).toEqual([{ text: "Cue: the shine.", lead: false }]);
    expect(shield.steps.map((s) => [s.title, s.jumps.map((j) => j.title)])).toEqual([
      ["Rising dair at once", ["2.2 Your shine hit"]],
      ["Delayed laser", ["2.1 You grabbed him", "2.2 Your shine hit"]],
    ]);
    expect(shield.steps[0].steps).toEqual([]);
  });
  it("is empty for a branch with nothing under it or that isn't there", () => {
    const p = plan();
    expect(flowSteps(p.t, p.shine)).toEqual([]);
    expect(flowSteps(p.t, "nope")).toEqual([]);
  });
});

describe("the boxes a note fills (round 1588)", () => {
  it("names a branch without its number", () => {
    expect(plainTitle("2.1 You grabbed him")).toBe("You grabbed him");
    expect(plainTitle("1.5. He is on your shield")).toBe("He is on your shield");
    expect(plainTitle("Neutral")).toBe("Neutral");
    expect(plainTitle("2.1")).toBe("2.1");
  });
  it("puts what comes before the first answer with the situation, and details under their answer", () => {
    const line = (text: string, lead = false) => ({ text, lead });
    expect(flowParts([line("The trap."), line("Stop short.", true), line("It misses."), line("Or full hop.", true)])).toEqual({
      know: [line("The trap.")],
      answers: [[line("Stop short.", true), line("It misses.")], [line("Or full hop.", true)]],
    });
    expect(flowParts([line("Hits f1."), line("Jump out from f4.")])).toEqual({ know: [line("Hits f1."), line("Jump out from f4.")], answers: [] });
    expect(flowParts([])).toEqual({ know: [], answers: [] });
  });
});

describe("a branch on the board as a branching picture (round 1588)", () => {
  const rectOf = (x: BoardItem) => ({ x: x.x, y: x.y, w: x.w, h: x.k === "shape" ? shapeHeight(x) : Math.ceil(x.text.length / Math.floor(x.w / 19)) * 41, s: x.s });
  /** A situation with `n` options, each with a long name and a long answer. */
  function situation(n: number) {
    let t: Tree = [];
    const top = addNode(t, "", { title: "1.5 He is on your shield" })!;
    t = top.tree;
    for (let i = 0; i < n; i++) t = addNode(t, top.id, { title: `Option ${i + 1} with a name that runs to the limit of sixty chars ok`, note: `-> Answer ${i + 1}: ${"shine out of shield and then grab him as he lands ".repeat(3)}\n-> A second answer` })!.tree;
    return { t, top: top.id };
  }
  it("knows a flow from a plain list", () => {
    const p = plan();
    expect(hasFlow(p.t, p.shield)).toBe(true);
    expect(hasFlow(p.t, p.falco)).toBe(false);
    expect(hasFlow(p.t, p.hit)).toBe(false);
    expect(hasFlow(p.t, "nope")).toBe(false);
  });
  it("draws the branch, a box for each branch under it and its first answer, joined by arrows", () => {
    const p = plan();
    const b = flowOnBoard(cleanBoard({}), p.t, p.shield)!;
    expect(b.items.map((x) => [x.k, x.text])).toEqual([
      ["shape", "He is on your shield"],
      ["shape", "Rising dair at once"],
      ["text", "Shine out of shield."],
      ["shape", "Delayed laser"],
      ["text", "Grab him as he lands, or shine"],
    ]);
    expect(b.links.map((l) => [b.items.findIndex((x) => x.id === l.a), b.items.findIndex((x) => x.id === l.b)])).toEqual([[0, 1], [1, 2], [0, 3], [3, 4]]);
    expect(cleanBoard(JSON.parse(JSON.stringify(b)))).toEqual(b);
    // An answer that is only a link is named by where it goes; a branch with no notes is a box alone.
    const q = flowOnBoard(cleanBoard({}), addNode(addNode(p.t, p.shield, { title: "Goes away", note: "-> 2.1" })!.tree, p.shield, { title: "Waits" })!.tree, p.shield)!;
    expect(q.items.slice(5).map((x) => x.text)).toEqual(["Goes away", "→ You grabbed him", "Waits"]);
  });
  it.each([3, 7, 8, 14, 20])("keeps %i branches on the board, apart from each other, with no arrow through a box", (n) => {
    const s = situation(n);
    const b = flowOnBoard(cleanBoard({}), s.t, s.top)!;
    const shown = Math.min(n, FLOW_BOARD);
    expect(b.items).toHaveLength(1 + shown * 2);
    expect(b.links).toHaveLength(shown * 2);
    for (const x of b.items) expect(x.text.length).toBeLessThanOrEqual(80);
    const rects = b.items.map(rectOf);
    for (const r of rects) expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= BOARD.w && r.y + r.h <= BOARD.h, JSON.stringify(r)).toBe(true);
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const [a, c] = [rects[i], rects[j]];
        expect(a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h, `${b.items[i].text} / ${b.items[j].text}`).toBe(false);
      }
    // Each arrow, walked from end to end, stays out of every box but the two it joins.
    for (const l of b.links) {
      const [ia, ib] = [b.items.findIndex((x) => x.id === l.a), b.items.findIndex((x) => x.id === l.b)];
      const line = linkLine(rects[ia], rects[ib])!;
      expect(line).not.toBeNull();
      for (let k = 0; k <= 40; k++) {
        const [x, y] = [line[0] + ((line[2] - line[0]) * k) / 40, line[1] + ((line[3] - line[1]) * k) / 40];
        rects.forEach((r, i) => {
          if (i !== ia && i !== ib) expect(x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h, `arrow to ${b.items[ib].text} crosses ${b.items[i].text}`).toBe(false);
        });
      }
    }
  });
  it("says no when the branch isn't there or the board hasn't room", () => {
    const s = situation(8);
    expect(flowOnBoard(cleanBoard({}), s.t, "nope")).toBeNull();
    const full = cleanBoard({ items: Array.from({ length: BOARD.items - 10 }, (_, i) => ({ id: `note-${i}`, k: "note", x: 10 + i, y: 10, text: "x" })) });
    expect(flowOnBoard(full, s.t, s.top)).toBeNull();
  });
});
