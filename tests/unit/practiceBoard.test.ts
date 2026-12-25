// The practice board's plain logic (lib/practiceBoard.ts): cleaning what was stored, staying within its space, and
// the drawing helpers.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/lib/characters";
import { cleanDoc, docIsEmpty, EMPTY_DOC } from "@/lib/practice";
import { BOARD, boardFull, boardSize, changeBoard, changeList, cleanBoard, MAP_CHALK, skillMap, cleanItem, cleanStroke, decodeBoard, edgePoint, encodeBoard, fitBoard, freshIds, ink, inkOn, linkLine, paper, shapeHeight, shareable, simplify, stagePicture, STICKER_GAMES, stickerCostumes, stickerIcon, strokeNear, strokePath, type Stroke } from "@/lib/practiceBoard";
import { wrap } from "@/lib/practiceBoardImage";

const pen = (id: string, n: number): Stroke => ({ id, k: "pen", c: 1, w: 2, p: Array.from({ length: n * 2 }, (_, i) => 100 + i * 3) });

describe("cleaning a stored board", () => {
  it("keeps good strokes and items and drops junk", () => {
    const b = cleanBoard({
      strokes: [pen("aaaa-1", 5), { k: "wiggle", p: [1, 2, 3, 4] }, { k: "line", p: [1, 2] }, { k: "arrow", c: 99, w: 9, p: [10.4, 20.6, 5000, -3] }],
      items: [{ k: "note", x: 10, y: 20, w: 200, c: 2, text: "wavedash out of shield" }, { k: "stage", text: "nowhere" }, { k: "stage", text: "battlefield", x: 5, y: 5 }, { k: "sticker" }],
    });
    expect(b.strokes.map((s) => s.k)).toEqual(["pen", "arrow"]);
    expect(b.strokes[1]).toMatchObject({ c: 7, w: 3, p: [10, 21, BOARD.w, 0] });
    expect(b.items.map((x) => x.k)).toEqual(["note", "stage"]);
    expect(b.items[0].text).toBe("wavedash out of shield");
  });
  it("returns an empty board for anything that isn't one", () => {
    expect(cleanBoard(null)).toEqual({ items: [], strokes: [], links: [] });
    expect(cleanBoard("x")).toEqual({ items: [], strokes: [], links: [] });
    expect(cleanStroke({ k: "pen", p: [] })).toBeNull();
    expect(cleanItem({ k: "goal" })).toBeNull();
  });
  it("keeps a goal pin only while its goal exists, and one pin per goal", () => {
    const items = [
      { k: "goal", goal: "goal-1", x: 0, y: 0 },
      { k: "goal", goal: "goal-1", x: 50, y: 50 },
      { k: "goal", goal: "goal-gone", x: 0, y: 0 },
    ];
    expect(cleanBoard({ items }, new Set(["goal-1"])).items).toHaveLength(1);
  });
  it("cuts long words and keeps sizes within the board", () => {
    const it = cleanItem({ k: "text", x: -50, y: 99999, w: 5, text: "x".repeat(1000) })!;
    expect(it.text).toHaveLength(BOARD.text);
    expect(it.x).toBe(0);
    expect(it.y).toBe(BOARD.h - 40);
    expect(it.w).toBe(BOARD.minW);
  });
});

describe("the board's space", () => {
  it("drops the oldest drawing first when it's too big, and keeps notes", () => {
    const strokes = Array.from({ length: 60 }, (_, i) => pen(`s-${String(i).padStart(4, "0")}`, 300));
    const big = { items: [cleanItem({ k: "note", text: "keep me" })!], strokes, links: [] };
    expect(boardSize(big)).toBeGreaterThan(BOARD.chars);
    const fitted = fitBoard(big);
    expect(boardSize(fitted)).toBeLessThanOrEqual(BOARD.chars);
    expect(fitted.items).toHaveLength(1);
    expect(fitted.strokes.at(-1)!.id).toBe("s-0059");
    expect(fitted.strokes[0].id).not.toBe("s-0000");
  });
  it("says when one more stroke wouldn't fit", () => {
    expect(boardFull({ items: [], strokes: [], links: [] }, 100)).toBe(false);
    expect(boardFull({ items: [], strokes: [], links: [] }, BOARD.chars)).toBe(true);
  });
  it("rides inside the practice plan", () => {
    const doc = cleanDoc({ goals: [{ id: "goal-1", text: "Edgeguard lower" }], board: { strokes: [pen("aaaa-1", 4)], items: [{ k: "goal", goal: "goal-1" }, { k: "goal", goal: "goal-2" }] } });
    expect(doc.board.strokes).toHaveLength(1);
    expect(doc.board.items).toHaveLength(1);
    expect(docIsEmpty(EMPTY_DOC)).toBe(true);
    expect(docIsEmpty({ ...EMPTY_DOC, board: doc.board })).toBe(false);
    // A plan saved before the board existed still loads.
    expect(cleanDoc({ goals: [] }).board).toEqual({ items: [], strokes: [], links: [] });
  });
});

describe("drawing helpers", () => {
  it("simplifies a straight line to its ends and keeps corners", () => {
    expect(simplify([0, 0, 10, 0.2, 20, -0.1, 30, 0])).toEqual([0, 0, 30, 0]);
    expect(simplify([0, 0, 50, 0, 50, 50])).toEqual([0, 0, 50, 0, 50, 50]);
  });
  it("makes a path for every kind of stroke", () => {
    for (const k of ["pen", "line", "arrow", "box", "ring"] as const) {
      const d = strokePath({ id: "aaaa", k, c: 0, w: 2, p: [10, 10, 200, 120] });
      expect(d.startsWith("M")).toBe(true);
      expect(d).not.toContain("NaN");
    }
    expect(strokePath({ id: "aaaa", k: "pen", c: 0, w: 2, p: [5, 5] })).toContain("M5 5");
  });
  it("finds strokes under the eraser", () => {
    const line: Stroke = { id: "aaaa", k: "line", c: 0, w: 1, p: [0, 0, 100, 0] };
    expect(strokeNear(line, 50, 5, 6)).toBe(true);
    expect(strokeNear(line, 50, 40, 6)).toBe(false);
    const box: Stroke = { id: "bbbb", k: "box", c: 0, w: 1, p: [0, 0, 100, 100] };
    expect(strokeNear(box, 100, 50, 6)).toBe(true);
    expect(strokeNear(box, 50, 50, 6)).toBe(false);
    const ring: Stroke = { id: "cccc", k: "ring", c: 0, w: 1, p: [0, 0, 100, 100] };
    expect(strokeNear(ring, 100, 50, 6)).toBe(true);
    expect(strokeNear(ring, 50, 50, 6)).toBe(false);
  });
  it("draws each stage from the game's own shape", () => {
    const pic = stagePicture("battlefield", 560)!;
    expect(pic.platforms).toHaveLength(3);
    expect(pic.ledges).toHaveLength(2);
    expect(pic.h).toBeGreaterThan(100);
    expect(pic.h).toBeLessThan(560);
    expect(stagePicture("nowhere", 560)).toBeNull();
  });
});

// Round 1338: any colour, flowcharts and sharing.
describe("colours", () => {
  it("keeps a chalk number or a picked colour, and nothing else", () => {
    expect(cleanStroke({ k: "pen", c: "#12ABef", p: [1, 2, 3, 4] })!.c).toBe("#12abef");
    expect(cleanStroke({ k: "hi", c: 7, p: [1, 2, 3, 4] })!.c).toBe(7);
    expect(cleanStroke({ k: "pen", c: "red; background:url(x)", p: [1, 2, 3, 4] })!.c).toBe(0);
    expect(ink(2)).toBe("#ff8fb1");
    expect(ink("#123456")).toBe("#123456");
    expect(paper(99)).toBe(paper(1));
  });
  it("picks words that read on the colour", () => {
    expect(inkOn("#fff1a6")).toBe("#2a2620");
    expect(inkOn("#101040")).toBe("#f6f3ea");
  });
});

describe("flowcharts", () => {
  const board = () =>
    cleanBoard({
      items: [
        { id: "step-1", k: "shape", s: "round", x: 100, y: 100, w: 260, text: "Start" },
        { id: "step-2", k: "shape", s: "blob", x: 100, y: 400, w: 260, text: "" },
        { id: "star-1", k: "sticker", x: 600, y: 100, text: "⭐" },
        { k: "sticker", text: "far too long to be a sticker" },
      ],
      links: [
        { id: "link-1", a: "step-1", b: "step-2", c: 3 },
        { id: "link-2", a: "step-1", b: "step-2" },
        { id: "link-3", a: "step-2", b: "step-1" },
        { id: "link-4", a: "step-1", b: "gone-9" },
        { id: "link-5", a: "step-1", b: "step-1" },
      ],
    });
  it("keeps shapes (empty ones too) and stickers, and gives an unknown outline a plain box", () => {
    const b = board();
    expect(b.items.map((x) => x.k)).toEqual(["shape", "shape", "sticker"]);
    expect(b.items[1].s).toBe("rect");
    expect(shapeHeight({ w: 200, s: "diamond" })).toBeGreaterThan(shapeHeight({ w: 200, s: "rect" }));
  });
  it("keeps one arrow per pair and direction, and none to things that are gone", () => {
    expect(board().links.map((l) => l.id)).toEqual(["link-1", "link-3"]);
  });
  it("drops a thing\u0027s arrows with it", () => {
    const b = board();
    expect(cleanBoard({ ...b, items: b.items.filter((x) => x.id !== "step-2") }).links).toEqual([]);
  });
  it("draws the arrow from edge to edge", () => {
    const a = { x: 0, y: 0, w: 100, h: 50 };
    const b = { x: 0, y: 300, w: 100, h: 50 };
    expect(linkLine(a, b)).toEqual([50, 56, 50, 294]);
    expect(linkLine(a, { x: 10, y: 10, w: 100, h: 50 })).toBeNull();
    // An oval and a diamond are met on their own outline, inside the corner of the box.
    const [ox] = edgePoint({ x: 0, y: 0, w: 200, h: 100, s: "oval" }, 1000, 500, 0);
    const [dx] = edgePoint({ x: 0, y: 0, w: 200, h: 100, s: "diamond" }, 1000, 500, 0);
    const [rx] = edgePoint({ x: 0, y: 0, w: 200, h: 100 }, 1000, 500, 0);
    expect(rx).toBe(200);
    expect(ox).toBeLessThan(rx);
    expect(dx).toBeLessThan(ox);
  });
});

describe("sharing a board", () => {
  const mine = () =>
    cleanBoard(
      {
        items: [
          { id: "note-1", k: "note", x: 50, y: 60, w: 240, c: "#aabbcc", text: "Edgeguard lower" },
          { id: "goal-pin", k: "goal", goal: "goal-1", x: 400, y: 60, w: 280 },
          { id: "step-1", k: "shape", s: "diamond", x: 50, y: 400, w: 260, text: "Did they tech?" },
        ],
        strokes: [pen("pen-0001", 40), { id: "arrow-01", k: "arrow", c: 2, w: 3, p: [10, 20, 300, 400] }],
        links: [{ id: "link-1", a: "note-1", b: "step-1", c: 4 }],
      },
      new Set(["goal-1"]),
    );
  const goals = [{ id: "goal-1", text: "Stop rolling in", cue: "Hold shield" }];
  it("sends pinned goals as notes", () => {
    const b = shareable(mine(), goals);
    expect(b.items.find((x) => x.id === "goal-pin")).toMatchObject({ k: "note", text: "Stop rolling in\n▸ Hold shield" });
    expect(shareable(mine(), []).items.map((x) => x.id)).toEqual(["note-1", "step-1"]);
  });
  it("goes into a link and comes back the same", async () => {
    const sent = shareable(mine(), goals);
    const code = await encodeBoard(sent);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(code!.length).toBeLessThan(BOARD.shareChars);
    const back = (await decodeBoard(code!))!;
    expect(back.items.map((x) => [x.k, x.x, x.y, x.w, x.c, x.text, x.s])).toEqual(sent.items.map((x) => [x.k, x.x, x.y, x.w, x.c, x.text, x.s]));
    expect(back.strokes.find((s) => s.k === "arrow")!.p).toEqual([10, 20, 300, 400]);
    // The hand-drawn line is straight here, so the coarser copy is its two ends.
    const line = back.strokes.find((s) => s.k === "pen")!.p;
    expect(line.slice(0, 2)).toEqual([100, 103]);
    expect(line.slice(-2)).toEqual(pen("x", 40).p.slice(-2));
    expect(back.links).toHaveLength(1);
    expect(back.items.find((x) => x.id === back.links[0].b)!.text).toBe("Did they tech?");
  });
  it("refuses a link that isn\u0027t a board", async () => {
    expect(await decodeBoard("not-a-board")).toBeNull();
    expect(await decodeBoard("")).toBeNull();
    expect(await decodeBoard((await encodeBoard({ items: [], strokes: [], links: [] }))!)).toBeNull();
  });
  it("gives a copied board its own ids, arrows still joined", () => {
    const b = shareable(mine(), goals);
    const copy = freshIds(b);
    expect(copy.items.some((x) => b.items.some((y) => y.id === x.id))).toBe(false);
    expect(copy.items.find((x) => x.id === copy.links[0].a)!.text).toBe("Edgeguard lower");
  });
});

describe("words in the picture", () => {
  const measure = (s: string) => s.length * 10;
  it("wraps at the width and keeps the player\u0027s line breaks", () => {
    expect(wrap(measure, "one two three four", 90)).toEqual(["one two", "three", "four"]);
    expect(wrap(measure, "a\n\nb", 90)).toEqual(["a", "", "b"]);
  });
  it("cuts a word that is too long for a line", () => {
    const rows = wrap(measure, "abcdefghijklmnop", 50);
    expect(rows.join("")).toBe("abcdefghijklmnop");
    expect(rows.every((r) => r.length <= 5)).toBe(true);
  });
});

describe("character stickers", () => {
  it("knows a character's stock icon and nothing made up", () => {
    expect(stickerIcon("melee/fox")).toBe("/stock/melee/fox.webp");
    expect(stickerIcon("ultimate/king-k-rool")).toBe("/stock/ultimate/king-k-rool.webp");
    expect(stickerIcon("⭐")).toBeNull();
    expect(stickerIcon("melee/nobody")).toBeNull();
    expect(stickerIcon("nogame/fox")).toBeNull();
    expect(stickerIcon("melee/fox/../../x")).toBeNull();
    expect(STICKER_GAMES).toContain("melee");
    expect(STICKER_GAMES).not.toContain("pplus");
  });
  it("keeps a character sticker, drops an unknown one, and carries it through a shared link", async () => {
    const b = cleanBoard({ items: [{ id: "fox-1", k: "sticker", x: 300, y: 200, w: 90, text: "melee/fox" }, { k: "sticker", text: "melee/nobody" }] });
    expect(b.items.map((x) => x.text)).toEqual(["melee/fox"]);
    const back = await decodeBoard((await encodeBoard(b)) ?? "");
    expect(back?.items.map((x) => x.text)).toEqual(["melee/fox"]);
  });
});

describe("character sticker costumes", () => {
  it("offers each costume, the default first, and only ones that exist", () => {
    expect(stickerCostumes("melee", "fox")).toEqual(["melee/fox", "melee/fox/2", "melee/fox/3", "melee/fox/4"]);
    expect(stickerCostumes("melee", "nobody")).toEqual([]);
    expect(stickerIcon("melee/fox/3")).toBe("/stock/melee/costumes/fox-3.webp");
    for (const bad of ["melee/fox/1", "melee/fox/5", "melee/fox/0", "melee/fox/x", "melee/fox/2/3", "melee/fox/02"]) expect(stickerIcon(bad)).toBeNull();
  });
  it("has a picture on disk for every costume it offers", () => {
    for (const game of STICKER_GAMES)
      for (const c of CHARACTERS[game])
        for (const text of stickerCostumes(game, c.key)) expect(existsSync(`public${stickerIcon(text)}`), text).toBe(true);
  });
  it("keeps a costume sticker when the board is cleaned", () => {
    expect(cleanBoard({ items: [{ k: "sticker", text: "melee/fox/3" }, { k: "sticker", text: "melee/fox/9" }] }).items.map((x) => x.text)).toEqual(["melee/fox/3"]);
  });
});

describe("the skill map", () => {
  const words = { middle: "Melee", areas: ["Movement", "Neutral", "Punish", "Shields", "DI", "Ledge", "Improving", "Doubles"], legend: ["Yellow: now", "Blue: later", "Green: comfortable"] as [string, string, string] };
  it("puts a middle, a shape per area joined to it and a legend on the board, all inside it and none overlapping", () => {
    for (const at of [[1200, 750], [0, 0], [2400, 1500]] as [number, number][]) {
      const b = skillMap(cleanBoard({}), words, at)!;
      const shapes = b.items.filter((x) => x.k === "shape");
      expect(shapes.map((x) => x.text)).toEqual(["Melee", ...words.areas]);
      expect(b.items.filter((x) => x.k === "text").map((x) => x.c)).toEqual([MAP_CHALK.now, MAP_CHALK.later, MAP_CHALK.ok]);
      expect(b.links).toHaveLength(8);
      expect(b.links.every((l) => l.a === shapes[0].id)).toBe(true);
      const rects = b.items.map((x) => ({ x: x.x, y: x.y, w: x.w, h: x.k === "shape" ? shapeHeight(x) : 48 }));
      for (const r of rects) expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= BOARD.w && r.y + r.h <= BOARD.h, JSON.stringify(r)).toBe(true);
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
          const [p, q] = [rects[i], rects[j]];
          expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, `${b.items[i].text} / ${b.items[j].text}`).toBe(false);
        }
      // What it adds is what the cleaner keeps.
      expect(cleanBoard(JSON.parse(JSON.stringify(b)))).toEqual(b);
    }
  });
  it("keeps what was there, and says no when there's no room", () => {
    const some = cleanBoard({ items: [{ id: "note-1", k: "note", x: 10, y: 10, text: "mine" }] });
    expect(skillMap(some, words, [1200, 750])!.items[0].text).toBe("mine");
    const full = cleanBoard({ items: Array.from({ length: BOARD.items - 5 }, (_, i) => ({ id: `note-${i}`, k: "note", x: 10 + i, y: 10, text: "x" })) });
    expect(skillMap(full, words, [1200, 750])).toBeNull();
  });
});

describe("a change made again on another device's copy", () => {
  const note = (id: string, text = id, x = 40) => cleanItem({ id, k: "note", text, x, y: 40, w: 220, c: 1 })!;
  const board = (items: string[], strokes: string[] = []) => ({ items: items.map((id) => note(id)), strokes: strokes.map((id) => pen(id, 3)), links: [] });
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

  it("gives exactly the new board when nothing else changed, order included", () => {
    const from = board(["note-1", "note-2", "note-3"], ["pen-1"]);
    const to = { ...from, items: [from.items[1], from.items[2], { ...from.items[0], x: 500 }], strokes: [] };
    expect(changeBoard(from, to, from)).toEqual(to);
    expect(changeBoard(to, from, to)).toEqual(from);
  });
  it("adds, changes and removes only its own things", () => {
    const from = board(["note-1", "note-2"], ["pen-1"]);
    const now = board(["note-1", "note-2", "theirs"], ["pen-1", "pen-theirs"]);
    const to = { items: [note("note-1", "new words"), note("mine")], strokes: [], links: [] };
    const out = changeBoard(from, to, now);
    expect(ids(out.items)).toEqual(["note-1", "theirs", "mine"]);
    expect(out.items[0].text).toBe("new words");
    expect(ids(out.strokes)).toEqual(["pen-theirs"]);
  });
  it("undoes one change without taking the other device's drawing with it", () => {
    const from = board(["note-1"]);
    const to = board(["note-1", "mine"]);
    const now = board(["note-1", "mine", "theirs"], ["pen-theirs"]);
    const undone = changeBoard(to, from, now);
    expect(ids(undone.items)).toEqual(["note-1", "theirs"]);
    expect(ids(undone.strokes)).toEqual(["pen-theirs"]);
    expect(ids(changeBoard(from, to, undone).items)).toEqual(["note-1", "theirs", "mine"]);
  });
  it("leaves alone what the other device changed or removed", () => {
    const from = [note("note-1"), note("note-2")];
    const out = changeList(from, [...from, note("mine")], [note("note-1", "their words")]);
    expect(out.map((x) => [x.id, x.text])).toEqual([["note-1", "their words"], ["mine", "mine"]]);
  });
  it("is safe to make twice", () => {
    const from = board(["note-1"]);
    const to = board(["note-1", "mine"]);
    expect(changeBoard(from, to, changeBoard(from, to, from))).toEqual(to);
  });
});
