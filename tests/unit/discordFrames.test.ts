// The Discord bot's Melee frame data (round 1690): suggestions while typing, the answers, the GIFs, and registering.
import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHARACTERS } from "@/lib/characters";
import { crouchCancelAnswer, framesAnswer, moveAnswer, moveGifPath, suggestions } from "@/lib/discordFrames";
import type { Interaction } from "@/lib/discordInteractions";
import { registerCommands } from "@/lib/discordRegister";
import { frameMoves } from "@/lib/frameDataFiles";
import { GIF_H, GIF_W, moveFrames, moveGif, type Pixels } from "@/lib/frameGif";
import type { PictureFile } from "@/lib/frameShapes";
import { translate, type Lang, type MessageKey, type Values } from "@/lib/i18n/core";

vi.mock("server-only", () => ({}));
type Card = { type: number; data: { content?: string; flags?: number; embeds?: { title: string; url: string; description?: string; fields?: { name: string; value: string }[]; image?: { url: string } }[] } };
const say = (lang: Lang) => (k: MessageKey, v?: Values) => translate(lang, k, v);
const T = say("en");
const typing = (name: string, value: string, locale = "en-US"): Interaction => ({ type: 4, locale, data: { name: "x", options: [{ name: "move", type: 3, value: "fox/usmash" }, { name, type: 3, value, focused: true }].filter((o) => o.name !== "move" || name !== "move" || "focused" in o) } });
const choices = (i: Interaction) => (suggestions(i) as { type: number; data: { choices: { name: string; value: string }[] } }).data.choices;

describe("suggestions while typing", () => {
  it("finds moves the way players say them", () => {
    expect(choices(typing("move", "fox up sm"))[0]).toEqual({ name: "Fox: Up smash", value: "fox/usmash" });
    expect(choices(typing("move", "falcon knee"))[0].value).toBe("captain-falcon/fair");
    expect(choices(typing("move", "fox up smash", "ja"))[0].name).toBe("Fox: 上スマッシュ");
  });
  it("offers examples for nothing, a character's moves for just their name, and characters where one is asked for", () => {
    expect(choices(typing("move", "")).length).toBe(8);
    expect(choices(typing("move", "f")).length).toBe(8); // one letter says too little
    const marth = choices(typing("move", "marth"));
    expect(marth.length).toBe(25);
    expect(marth.every((c) => c.value.startsWith("marth/"))).toBe(true);
    expect(choices(typing("target", "puff"))[0].value).toBe("jigglypuff");
    expect(choices(typing("target", "")).length).toBe(25);
    expect(choices(typing("move", "zzzzqq"))).toEqual([]);
  });
});

describe("answers", () => {
  it("/move: numbers, link and moving picture", async () => {
    const e = ((await moveAnswer(T, "fox/usmash")) as Card).data.embeds![0];
    expect(e.title).toBe("Fox: Up smash");
    expect(new URL(e.url).pathname).toBe("/frame-data/fox/usmash");
    expect(e.fields!.find((f) => f.name === "Hits")!.value).toBe("7–17");
    expect(new URL(e.image!.url).pathname).toBe("/api/discord/move/fox/usmash.gif");
    // Typed and sent without picking a suggestion.
    expect(((await moveAnswer(T, "falcon knee")) as Card).data.embeds![0].title).toBe("Captain Falcon: Forward air");
  });
  it("/crouchcancel: the calculator's own percents", async () => {
    const e = ((await crouchCancelAnswer(T, "marth/fair", "bowser")) as Card).data.embeds![0];
    expect(e.title).toBe("Marth: Forward air → Bowser");
    expect(e.description).toContain("Box 1 · 9%**: ASDI down 87% · Crouch cancel 167%");
    expect(((await crouchCancelAnswer(T, "fox/grab", "marth")) as Card).data.embeds![0].description).toBe("This move doesn't knock anyone back.");
  });
  it("/character, and what isn't there (only the asker sees that, without pings or formatting)", async () => {
    const i: Interaction = { type: 2, locale: "en-US", data: { name: "character" } };
    expect(((await framesAnswer(i, "character", { name: "fox" })) as Card).data.embeds![0].fields!.find((f) => f.name === "Weight")!.value).toBe("75");
    const none = (await framesAnswer(i, "move", { move: "@everyone **zzqq** <@1>" })) as Card;
    expect(none.data.flags).toBe(64);
    expect(none.data.content).not.toMatch(/[@*<]/);
  });
  it("stays within Discord's limits for every move, in every language", async () => {
    for (const lang of ["en", "es", "fr", "ja"] as const) for (const c of CHARACTERS.melee) for (const m of await frameMoves(c.key)) {
      for (const a of [await moveAnswer(say(lang), `${c.key}/${m.k}`), await crouchCancelAnswer(say(lang), `${c.key}/${m.k}`, "fox")]) {
        const e = (a as Card).data.embeds![0];
        const where = `${lang} ${c.key} ${m.k}`;
        expect(e.title.length, where).toBeLessThanOrEqual(256);
        expect((e.description ?? "").length, where).toBeLessThanOrEqual(4096);
        expect((e.fields ?? []).length, where).toBeLessThanOrEqual(25);
        for (const f of e.fields ?? []) expect(f.value.length > 0 && f.value.length <= 1024, `${where} ${f.name}`).toBe(true);
        expect(JSON.stringify(e).includes("undefined"), where).toBe(false);
      }
    }
  });
});

describe("the moving pictures", () => {
  it("draws the hit in red on the frame it's out, over the painted character", async () => {
    const dir = "public/outlines/melee/framedata/fox";
    if (!existsSync(dir)) return; // not in the public copy
    const p = JSON.parse(readFileSync(`${dir}/usmash.json`, "utf8")) as PictureFile;
    const sheets: Pixels[] = await Promise.all(p.sheets.map(async (s) => {
      const { data, info } = await sharp(`${dir}/${s.split("?")[0]}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height };
    }));
    const m = (await frameMoves("fox")).find((x) => x.k === "usmash")!;
    const red = (px: Uint8Array) => {
      let n = 0;
      for (let i = 0; i < GIF_W * (GIF_H - 20) * 4; i += 4) if (px[i] > 235 && px[i + 1] < 120 && px[i + 2] < 110) n++;
      return n;
    };
    const frames = moveFrames(m, p, sheets);
    expect(frames.length).toBe(41);
    expect(red(frames[2].data)).toBe(0);
    expect(red(frames[8].data)).toBeGreaterThan(100);
    const gif = await sharp(Buffer.from(moveGif(m, p, sheets)), { animated: true }).metadata();
    expect([gif.width, gif.pageHeight, gif.loop]).toEqual([GIF_W, GIF_H, 0]);
    expect(await moveGifPath("fox", "usmash")).toMatch(/^\/api\/discord\/move\/fox\/usmash\.gif\?h=[0-9a-f]{8}$/);
  });
});

describe("registering the commands", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("only on the live site, and only once it's set up", async () => {
    const fetch = vi.fn(async () => Response.json([{}, {}]));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await registerCommands()).toBe("not live");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("DISCORD_APP_ID", "");
    expect(await registerCommands()).toBe("not set up");
    expect(fetch).not.toHaveBeenCalled();
    vi.stubEnv("DISCORD_APP_ID", "123456789012345678");
    vi.stubEnv("DISCORD_BOT_TOKEN", "test");
    expect(await registerCommands()).toEqual({ commands: 2 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("says when Discord refuses, without the token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "nope" }, { status: 400 })));
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("DISCORD_APP_ID", "123456789012345678");
    vi.stubEnv("DISCORD_BOT_TOKEN", "sekret");
    await expect(registerCommands()).rejects.toThrow("Discord said 400");
    await expect(registerCommands()).rejects.not.toThrow("sekret");
  });
});
