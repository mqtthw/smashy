// Melee's frame data pages (round 1689): the rules behind the numbers, the search box, the files, and the GIF maker.
import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { activeFrames, damageText, FRAME_SECTIONS, hitSpans, knockHits, moveName, moveSlug, strip, type FrameMove, type FramePictures } from "@/lib/frameData";
import { findMove, FRAME_STATS, frameMoves, framePictures, pictureUrl } from "@/lib/frameDataFiles";
import { hitlag, knockback, lCanceled, percentFor, shieldstun, staleness } from "@/lib/frameMath";
import { EXAMPLES, exampleMove, searchFrames } from "@/lib/frameSearch";
import { makeGif } from "@/lib/gif";
import { CHARACTERS } from "@/lib/characters";
import { translate, type Lang, type MessageKey } from "@/lib/i18n/core";
import { en } from "@/lib/i18n/enFull";

const EVERYONE = CHARACTERS.melee.map((c) => c.key);
const say = (lang: Lang) => (k: MessageKey, v?: Parameters<typeof translate>[2]) => translate(lang, k, v);
const T = say("en");

describe("the game's rules", () => {
  const fair = { damage: 9, growth: 70, set: 0, base: 20 }; // Marth's forward air, not the tip
  it("knocks Bowser down at 87% through ASDI down and 167% through crouch cancel", () => {
    expect(Math.ceil(percentFor(fair, 80, 117)!)).toBe(87);
    expect(Math.ceil(percentFor(fair, 120, 117)!)).toBe(167);
  });
  it("finds the percent its own formula gives", () => {
    for (const stale of [1, 0.91, 0.55]) for (const w of [55, 80, 117]) expect(knockback(fair, percentFor(fair, 80, w, stale)!, w, stale)).toBeCloseTo(80, 6);
  });
  it("never and always", () => {
    expect(percentFor({ damage: 5, growth: 100, set: 20, base: 0 }, 80, 60)).toBeNull(); // set knockback, however hurt
    expect(percentFor({ damage: 20, growth: 0, set: 0, base: 100 }, 80, 60)).toBe(0);
    expect(percentFor({ damage: 1, growth: 5, set: 0, base: 0 }, 120, 117)).toBeNull();
  });
  it("wears moves out", () => {
    expect(staleness([])).toBe(1);
    expect(staleness([0])).toBeCloseTo(0.91);
    expect(staleness([0, 1, 2, 3, 4, 5, 6, 7, 8])).toBeCloseTo(0.55);
    expect(percentFor(fair, 80, 87, 0.55)!).toBeGreaterThan(percentFor(fair, 80, 87)!);
  });
  it("shield stun, hitlag and L-canceling", () => {
    expect([4, 9, 10, 13, 20, 28].map(shieldstun)).toEqual([3, 6, 6, 7, 10, 14]);
    expect([hitlag(9), hitlag(12), hitlag(9, 2), hitlag(9, 0, true)]).toEqual([6, 7, 9, 4]);
    expect([lCanceled(15), lCanceled(24), lCanceled(1)]).toEqual([7, 12, 1]);
  });
});

describe("the moves", () => {
  it("has all 26 characters, their stats and every move's name in every language", async () => {
    expect(Object.keys(FRAME_STATS).sort()).toEqual([...EVERYONE].sort());
    for (const who of EVERYONE) {
      const moves = await frameMoves(who);
      expect(new Set(moves.map((m) => moveSlug(m.k))).size, who).toBe(moves.length);
      for (const m of moves) {
        expect(FRAME_SECTIONS).toContain(m.s);
        if (!m.n) expect(en, `${who} ${m.k}`).toHaveProperty([`frames.m.${m.k}`]);
        if (m.o) expect(en, `${who} ${m.k}`).toHaveProperty([`frames.note.${m.o}`]);
        expect(findMove(moves, moveSlug(m.k))).toBe(m);
      }
    }
  });
  it("matches numbers players know", async () => {
    const of = async (who: string, k: string) => (await frameMoves(who)).find((m) => m.k === k)!;
    const fox = await of("fox", "usmash");
    expect([activeFrames(fox), damageText(fox), fox.t]).toEqual([[7, 17], "13–18%", 41]);
    expect(activeFrames(await of("captain-falcon", "fair"))![0]).toBe(14); // the knee
    expect(activeFrames(await of("jigglypuff", "db"))).toEqual([1, 1]); // Rest
    expect(activeFrames(await of("fox", "db"))![0]).toBe(1); // the shine
    expect((await of("sheik", "db")).t).toBe(62); // Transform, both halves
    const fair = await of("marth", "fair");
    expect([fair.l, fair.ac, fair.f]).toEqual([15, [1, 27], 30]);
    expect(moveName(T, await of("marth", "sb-3u"))).toBe("Dancing Blade (3rd hit, up)");
    expect(knockHits(T, fair).map((h) => h.damage)).toEqual([10, 9, 13]);
  });
  it("draws a strip as long as the move", async () => {
    for (const who of EVERYONE) for (const m of await frameMoves(who)) if (m.t) {
      expect(strip(m).reduce((n, r) => n + r.n, 0), `${who} ${m.k}`).toBe(m.t);
      for (const [a, b] of hitSpans(m)) expect(a).toBeLessThanOrEqual(b);
    }
  });
});

describe("the pictures", () => {
  it("every move has one, and its files are there", async () => {
    for (const who of EVERYONE) {
      const [moves, pictures] = await Promise.all([frameMoves(who), framePictures(who)]);
      const dir = `public/outlines/melee/framedata/${who}`;
      for (const m of moves) {
        const url = pictureUrl(who, pictures, m.k);
        expect(url, `${who} ${m.k}`).toMatch(/\.json\?h=[0-9a-f]{8}$/);
        expect(pictures.c, `${who} ${m.k}`).toHaveProperty([m.k]);
        if (existsSync(dir)) expect(existsSync(`public${url!.split("?")[0]}`), url!).toBe(true); // not in the public copy
      }
    }
  });
  it("shows a frame for every frame counted", async () => {
    const dir = "public/outlines/melee/framedata/marth";
    if (!existsSync(dir)) return;
    const pictures: FramePictures = await framePictures("marth");
    for (const m of await frameMoves("marth")) {
      const p = pictures.p[m.k];
      const file = JSON.parse(readFileSync(`${dir}/${p.startsWith("=") ? p.slice(1) : m.k}.json`, "utf8"));
      if (m.t) expect(file.frames.length, m.k).toBe(m.t);
      if (m.h && !m.held) expect(file.hits[0][0], m.k).toBe(m.h[0].a);
    }
  });
});

describe("the search box", () => {
  const find = (q: string, lang: Lang = "en") => {
    const r = searchFrames(q, (m) => moveName(say(lang), m as FrameMove & { who: string }));
    return { who: r.characters[0], move: r.moves[0] && `${r.moves[0].who}/${r.moves[0].k}` };
  };
  it.each([
    ["fox up smash", "fox/usmash"], ["fox upsmash", "fox/usmash"], ["marth fsmash", "marth/fsmash"], ["falcon knee", "captain-falcon/fair"], ["knee", "captain-falcon/fair"],
    ["puff rest", "jigglypuff/db"], ["rest", "jigglypuff/db"], ["fox shine", "fox/db"], ["ganon dair", "ganondorf/dair"], ["captain falcon up air", "captain-falcon/uair"],
    ["peach dsmash", "peach/dsmash"], ["falco laser", "falco/nb"], ["up smash fox", "fox/usmash"], ["sheik up throw", "sheik/uthrow"], ["marth counter", "marth/db"],
  ])("%s", (q, move) => expect(find(q).move).toBe(move));
  it("a character alone, and other languages", () => {
    expect(find("marth").who).toBe("marth");
    expect(find("puff").who).toBe("jigglypuff");
    expect(find("fox 上スマッシュ", "ja").move).toBe("fox/usmash");
    expect(find("").move).toBeUndefined();
    for (const [who, k] of EXAMPLES) expect(exampleMove(who, k).k).toBe(k);
  });
});

describe("saving a GIF", () => {
  it("another program reads back the same frames", async () => {
    const [w, h] = [61, 47];
    // A gradient, noise (long codes, so the table fills and starts over) and a flat color.
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) % 256;
    const frames = [0, 1, 2].map((n) => {
      const data = new Uint8Array(w * h * 4);
      for (let i = 0; i < w * h; i++) data.set(n === 0 ? [(i % w) * 4, 90, 200, 255] : n === 1 ? [rand() & 0xc0, rand() & 0xc0, rand() & 0xc0, 255] : [255, 80, 0, 255], i * 4);
      return { data };
    });
    const gif = makeGif(frames, w, h, 3);
    const { data, info } = await sharp(Buffer.from(gif), { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([w, h * 3]);
    let worst = 0;
    for (let i = 0; i < data.length; i++) worst = Math.max(worst, Math.abs(data[i] - frames[Math.floor(i / (w * h * 4))].data[i % (w * h * 4)]));
    expect(worst).toBeLessThan(24);
    expect((await sharp(Buffer.from(gif), { animated: true }).metadata()).delay).toEqual([30, 30, 30]);
  });
});
