// The sample Fox plan (lib/practiceSample.ts) and the tree's links to the rest of the plan (lib/practiceTreeLinks.ts).
import { describe, expect, it } from "vitest";
import { LANGS } from "@/lib/i18n/base";
import { cleanDoc, LIMITS, type PracticeDoc } from "@/lib/practice";
import { BOARD, cleanBoard, shapeHeight } from "@/lib/practiceBoard";
import { focusGoal } from "@/lib/practiceFocus";
import { GUIDES } from "@/lib/practiceGuides";
import { boardInUse, foxSample, isSample, samplePlan, SAMPLES, takeSample, type SampleWords } from "@/lib/practiceSample";
import { addCharacter, addNode, childrenOf, cleanTree, patchNode, type Tree } from "@/lib/practiceTree";
import { branchRoutineName, nowBranches, routineFromBranch } from "@/lib/practiceTreeLinks";

const words: SampleWords = {
  title: "Fox: a sample practice board",
  credit: (by, title) => `This flowchart is ${by}’s video “${title}”, in short. Watch it for the full picture. Everything here is yours to change.`,
  drills: (by) => `Solo drills, from ${by}’s video`,
  areas: ["Neutral", "Punish", "Recovery", "Edgeguarding", "Defense", "Matchups"],
  ledge: "Ledge",
  movement: "Movement",
};
const empty = (): PracticeDoc => cleanDoc({});

describe("the Fox sample", () => {
  it("is built only from the Fox guides on the site, in every language, and survives cleaning whole", () => {
    for (const lang of LANGS) {
      const plan = foxSample(lang, words);
      const doc = takeSample(empty(), plan, false)!;
      expect(doc.routines.map((r) => r.name)).toEqual(["ssbmt-fox-practice-drills", "cody-fox-marth-edgeguard", "pipsqueak-fox-falcon-edgeguard"].map((key) => GUIDES.find((g) => g.key === key)!.routine.name[lang].slice(0, LIMITS.name).trim()));
      expect(plan.credits).toEqual(["Cody Schwab (iBDW)", "Pipsqueak", "SSBM Tutorials"]);
      // Nothing was dropped or cut on the way in.
      expect(doc.board.items).toHaveLength(plan.board.items.length);
      expect(doc.board.links).toHaveLength(plan.board.links.length);
      expect(doc.tree).toEqual(plan.tree);
      for (const it of plan.board.items) expect(it.text.length, it.text).toBeLessThan(BOARD.text);
      // Every step of the flowchart on the board is the guide's own words.
      const flow = GUIDES.find((g) => g.key === "cody-fox-marth-edgeguard")!;
      const texts = new Set(doc.board.items.map((x) => x.text));
      for (const step of [...flow.steps, ...(flow.steps[0].next ?? [])]) {
        expect(texts.has(step.when[lang]), step.when[lang]).toBe(true);
        expect(texts.has(step.then[lang]), step.then[lang]).toBe(true);
      }
    }
  });
  it("keeps everything on the board and its shapes off each other", () => {
    const b = foxSample("en", words).board;
    const shapes = b.items.filter((x) => x.k === "shape").map((x) => ({ x: x.x, y: x.y, w: x.w, h: shapeHeight(x), text: x.text }));
    for (const r of shapes) expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= BOARD.w && r.y + r.h <= BOARD.h, r.text).toBe(true);
    for (let i = 0; i < shapes.length; i++)
      for (let j = i + 1; j < shapes.length; j++) {
        const [p, q] = [shapes[i], shapes[j]];
        expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, `${p.text} / ${q.text}`).toBe(false);
      }
    for (const it of b.items) expect(it.x + it.w <= BOARD.w && it.y < BOARD.h - 40, `${it.k} ${it.text}`).toBe(true);
    expect(cleanBoard(JSON.parse(JSON.stringify(b)), new Set([b.items.find((x) => x.k === "goal")!.goal!]))).toEqual(b);
  });
  it("gives a new player a week, a focus, a pinned goal and a tree that starts the routines", () => {
    const plan = foxSample("en", words, new Date(2026, 11, 10));
    const d = takeSample(empty(), plan, false, new Date(2026, 11, 10))!;
    const name = (id: string) => d.routines.find((r) => r.id === id)?.name ?? "";
    expect(d.week.map(name)).toEqual(["", "Fox practice drills (SSBM Tutorials)", "Edgeguarding Marth (Cody’s flowchart)", "Fox practice drills (SSBM Tutorials)", "Edgeguarding Falcon as Fox (Pipsqueak’s flowchart)", "Fox practice drills (SSBM Tutorials)", ""]);
    expect(focusGoal(d)?.text).toBe("Edgeguarding Marth (Cody’s flowchart)");
    expect(d.board.items.find((x) => x.k === "goal")!.goal).toBe(focusGoal(d)!.id);
    const fox = d.tree.find((n) => !n.parent)!;
    expect(fox.icon).toBe("melee/fox");
    expect(childrenOf(d.tree, fox.id).map((n) => n.title)).toEqual([...words.areas, "Ledge"]);
    const edge = childrenOf(d.tree, fox.id)[3];
    expect(childrenOf(d.tree, edge.id).map((n) => [n.title, n.icon, name(n.routine), n.mark])).toEqual([
      ["Marth", "melee/marth", "Edgeguarding Marth (Cody’s flowchart)", 1],
      ["Captain Falcon", "melee/captain-falcon", "Edgeguarding Falcon as Fox (Pipsqueak’s flowchart)", 2],
    ]);
    expect(nowBranches(d.tree).map((path) => path.map((n) => n.title).join(" > "))).toEqual(["Fox > Edgeguarding > Marth"]);
    expect(cleanDoc(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
  it("leaves what the player has: their board, their week, their focus, and nothing doubled", () => {
    const mine = cleanDoc({
      goals: [{ id: "goal-mine", text: "My thing" }],
      routines: [{ id: "rout-mine", name: "My routine", blocks: [{ id: "blk-1", title: "x", minutes: 5 }] }],
      week: ["", "rout-mine", "", "", "", "", ""],
      board: { items: [{ id: "note-1", k: "note", x: 10, y: 10, text: "mine" }] },
      focus: { goal: "goal-mine", since: "2026-12-01T00:00:00.000Z" },
    });
    expect(boardInUse(mine)).toBe(true);
    const kept = takeSample(mine, foxSample("en", words), false)!;
    expect(kept.board.items.map((x) => x.text)).toEqual(["mine"]);
    expect(kept.week[1]).toBe("rout-mine");
    expect(kept.week[2]).not.toBe("");
    expect(focusGoal(kept)?.text).toBe("My thing");
    expect(kept.routines).toHaveLength(4);
    // Asked to replace the board: it is replaced. Used twice: nothing is doubled.
    expect(takeSample(mine, foxSample("en", words), true)!.board.items.length).toBeGreaterThan(20);
    const twice = takeSample(kept, foxSample("en", words), false)!;
    expect(twice.routines).toHaveLength(4);
    expect(twice.goals).toHaveLength(2);
    expect(twice.tree).toEqual(kept.tree);
  });
  it("says no when the routines don't fit", () => {
    const full = cleanDoc({ routines: Array.from({ length: LIMITS.routines - 2 }, (_, i) => ({ id: `rout-${i}`, name: `R${i}`, blocks: [{ id: `blk-${i}`, title: "x", minutes: 5 }] })) });
    expect(takeSample(full, foxSample("en", words), false)).toBeNull();
  });
});

describe("every sample", () => {
  const CHART = { fox: "cody-fox-marth-edgeguard", marth: "kodorin-marth-practice-plan", falco: "ssbmt-falco-practice", sheik: "m2k-sheik-salem", "captain-falcon": "s2j-falcon-approach", peach: "armada-peach-tips", jigglypuff: "hbox-puff-marth", "ice-climbers": "slug-ice-climbers-tech", pikachu: "axe-pikachu-marth", luigi: "ssbmt-luigi-game-plan", samus: "hugs-samus-neutral", yoshi: "amsa-yoshi-beginner-tips", ganondorf: "mekk-ganondorf-crash-course", "dr-mario": "franz-doc-crash-course", "donkey-kong": "junebug-dk-crash-course", mewtwo: "junebug-mewtwo-melee", mario: "junebug-mario-melee" };
  const TWO = ["ice-climbers", "pikachu", "luigi", "samus", "yoshi", "ganondorf", "dr-mario", "donkey-kong", "mewtwo", "mario"];
  it("is the guides' own words, whole, in every language, with nothing overlapping", () => {
    expect(SAMPLES).toEqual(["fox", "marth", "falco", "sheik", "captain-falcon", "peach", "jigglypuff", "ice-climbers", "pikachu", "luigi", "samus", "yoshi", "ganondorf", "dr-mario", "donkey-kong", "mewtwo", "mario"]);
    expect(isSample("marth") && !isSample("kirby")).toBe(true);
    for (const key of SAMPLES)
      for (const lang of LANGS) {
        const plan = samplePlan(key, lang, words);
        const doc = takeSample(empty(), plan, false)!;
        const at = `${key} ${lang}`;
        expect(doc.routines, at).toHaveLength(TWO.includes(key) ? 2 : 3);
        expect(doc.week.filter(Boolean), at).toHaveLength(5);
        expect(doc.board.items, at).toHaveLength(plan.board.items.length);
        expect(doc.board.links, at).toHaveLength(plan.board.links.length);
        expect(doc.board, at).toEqual(plan.board);
        expect(doc.tree, at).toEqual(plan.tree);
        expect(doc.tree[0].icon).toBe(`melee/${key}`);
        expect(focusGoal(doc)?.text, at).toBe(GUIDES.find((g) => g.key === CHART[key])!.routine.name[lang].slice(0, LIMITS.name).trim());
        for (const n of doc.tree) if (n.routine) expect(doc.routines.some((r) => r.id === n.routine), at).toBe(true);
        expect(nowBranches(doc.tree), at).toHaveLength(1);
        for (const it of plan.board.items) expect(it.text.length, `${at} ${it.text}`).toBeLessThan(BOARD.text);
        const texts = new Set(doc.board.items.map((x) => x.text));
        const flow = GUIDES.find((g) => g.key === CHART[key])!;
        const steps = key === "fox" ? [...flow.steps, ...(flow.steps[0].next ?? [])] : flow.steps.flatMap((s) => [s, ...(s.next ?? [])]).filter((s) => LANGS.every((l) => s.then[l].length < BOARD.text)).slice(0, 6);
        expect(steps.length, at).toBeGreaterThanOrEqual(5);
        for (const step of steps) expect(texts.has(step.when[lang]) && texts.has(step.then[lang]), `${at} ${step.when[lang]}`).toBe(true);
        expect(doc.board.items.filter((x) => x.k === "note" && x.c === 4), at).toHaveLength(key === "pikachu" ? 2 : 3);
        expect(new Set(doc.board.items.map((x) => x.text)).size, at).toBe(doc.board.items.length);
        const shapes = plan.board.items.filter((x) => x.k === "shape").map((x) => ({ x: x.x, y: x.y, w: x.w, h: shapeHeight(x), text: x.text }));
        for (const r of shapes) expect(r.x >= 0 && r.x + r.w <= BOARD.w && r.y + r.h <= BOARD.h, at).toBe(true);
        for (let i = 0; i < shapes.length; i++)
          for (let j = i + 1; j < shapes.length; j++) {
            const [p, q] = [shapes[i], shapes[j]];
            expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, `${at} ${p.text} / ${q.text}`).toBe(false);
          }
        for (const it of plan.board.items) expect(it.x + it.w <= BOARD.w && it.y < BOARD.h - 40, at).toBe(true);
      }
  });
  it("names its sources, and two samples that share a routine don't double it", () => {
    expect(samplePlan("marth", "en", words).credits).toEqual(["KoDoRiN", "PPMD"]);
    expect(samplePlan("falco", "en", words).credits).toEqual(["SSBM Tutorials", "Mang0", "PPMD"]);
    expect(samplePlan("sheik", "en", words).credits).toEqual(["Mew2King", "Pipsqueak", "SSBM Tutorials"]);
    expect(samplePlan("captain-falcon", "en", words).credits).toEqual(["S2J", "SSBM Tutorials", "PPMD"]);
    expect(samplePlan("peach", "en", words).credits).toEqual(["Armada", "CDK (SSBM Tutorials)", "PPMD"]);
    expect(samplePlan("jigglypuff", "en", words).credits).toEqual(["Hungrybox", "SSBM Tutorials", "PPMD"]);
    expect((["ice-climbers", "pikachu", "luigi", "samus", "yoshi", "ganondorf", "dr-mario", "donkey-kong", "mewtwo", "mario"] as const).map((k) => samplePlan(k, "en", words).credits)).toEqual([["SluG", "PPMD"], ["Axe", "PPMD"], ["SSBM Tutorials", "PPMD"], ["Hugs", "PPMD"], ["aMSa", "PPMD"], ["Mekk", "PPMD"], ["Franz", "PPMD"], ["Junebug", "PPMD"], ["Junebug", "PPMD"], ["Junebug", "PPMD"]]);
    const marth = takeSample(empty(), samplePlan("marth", "en", words), false)!;
    const both = takeSample(marth, samplePlan("falco", "en", words), false)!;
    expect(both.routines.map((r) => r.name)).toEqual(["Marth vs Fox, 10 minutes before bracket (KoDoRiN)", "Marth foundations (PPMD’s guide)", "Movement practice (PPMD)", "Falco practice (SSBM Tutorials)", "Falco vs Fox (Mang0’s review notes)"]);
    expect(both.tree.filter((n) => !n.parent).map((n) => n.title)).toEqual(["Marth", "Falco"]);
    // Falco's movement branches start the routine Marth's sample already added.
    const movement = both.routines.find((r) => r.name === "Movement practice (PPMD)")!;
    expect(both.tree.filter((n) => n.routine === movement.id)).toHaveLength(4);
    // The board was Marth's by then, so it stays.
    expect(both.board).toEqual(marth.board);
    expect(cleanDoc(JSON.parse(JSON.stringify(both)))).toEqual(both);
  });
});

describe("a routine from a branch", () => {
  const sample = () => {
    const fox = addCharacter([], "", "melee", "fox", ["Neutral", "Punish"])!;
    const punish = childrenOf(fox.tree, fox.id)[1];
    const a = addNode(fox.tree, punish.id, { title: "Up throw up air", note: "Watch their DI first\nsecond line" })!;
    const b = addNode(a.tree, punish.id, { title: "Tech chase on reaction" })!;
    return { doc: cleanDoc({ tree: b.tree }), fox: fox.id, punish: punish.id, a: a.id };
  };
  it("makes a block for each branch under it, names it after the path and links it", () => {
    const s = sample();
    expect(branchRoutineName(s.doc.tree, s.punish)).toBe("Fox: Punish");
    const made = routineFromBranch(s.doc, s.punish)!;
    expect(made.routine.name).toBe("Fox: Punish");
    expect(made.routine.blocks.map((b) => [b.title, b.minutes, b.note])).toEqual([["Up throw up air", 5, "Watch their DI first"], ["Tech chase on reaction", 5, ""]]);
    expect(made.doc.tree.find((n) => n.id === s.punish)!.routine).toBe(made.routine.id);
    expect(cleanDoc(JSON.parse(JSON.stringify(made.doc)))).toEqual(made.doc);
    // A branch with nothing under it is one block of itself.
    expect(routineFromBranch(s.doc, s.a)!.routine.blocks.map((b) => b.title)).toEqual(["Up throw up air"]);
  });
  it("says no when the routines are full or the branch is gone", () => {
    const s = sample();
    const full = cleanDoc({ ...s.doc, routines: Array.from({ length: LIMITS.routines }, (_, i) => ({ id: `rout-${i}`, name: `R${i}`, blocks: [{ id: `blk-${i}`, title: "x", minutes: 5 }] })) });
    expect(routineFromBranch(full, s.punish)).toBeNull();
    expect(routineFromBranch(s.doc, "nope-1234")).toBeNull();
  });
  it("lists what's marked Now with the way to it", () => {
    const s = sample();
    const t: Tree = cleanTree(patchNode(patchNode(s.doc.tree, s.a, { mark: 1 }), s.fox, { mark: 2 }));
    expect(nowBranches(t).map((p) => p.map((n) => n.title))).toEqual([["Fox", "Punish", "Up throw up air"]]);
    expect(nowBranches([])).toEqual([]);
  });
});
