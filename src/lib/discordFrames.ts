// The Discord bot's Melee frame data (round 1690, docs/discord-bot-plan.md): /move, /crouchcancel and /character, and
// the suggestions Discord shows while someone types. The numbers are the frame data pages' own. No database, so these
// work in any server, linked to a TO or not.
import { CHARACTERS, characterName } from "./characters";
import type { Interaction, Option } from "./discordInteractions";
import { knockHits, moveHref, moveName, STAT_ORDER, type FrameMove } from "./frameData";
import { FRAME_STATS, frameMoves, framePictures, hasFrameData, pictureUrl } from "./frameDataFiles";
import { moveFacts, percentText } from "./frameFacts";
import { ASDI_DOWN, CROUCH_CANCEL } from "./frameMath";
import { exampleMove, EXAMPLES, movesOfCharacter, searchFrames, type FoundMove } from "./frameSearch";
import { pickLang, translate, type MessageKey, type Values } from "./i18n/core";
import { siteUrl } from "./siteMeta";

type Tr = (key: MessageKey, values?: Values) => string;
export const FRAME_COMMANDS = ["move", "crouchcancel", "character"];
/** Discord's own limits. */
const MOST_CHOICES = 25;
const MOST_LINES = 8;
const COLOR = 0xff5a4f;

const say = (i: Interaction): Tr => {
  const lang = pickLang(i.locale ?? null);
  return (key, values) => translate(lang, key, values);
};
const page = (path: string) => new URL(path, siteUrl()).toString();
const who = (key: string) => characterName("melee", key) ?? key;
const named = (t: Tr) => (m: FoundMove) => moveName(t, m);
const idOf = (m: FoundMove) => `${m.who}/${m.k}`;

function focused(options: Option[] = []): Option | null {
  for (const o of options) {
    if (o.focused) return o;
    const inner = focused(o.options);
    if (inner) return inner;
  }
  return null;
}

/** What to suggest for what's typed so far. A choice's value is "fox/usmash" for a move, "fox" for a character. */
export function suggestions(i: Interaction): object {
  const t = say(i);
  const o = focused(i.data?.options);
  const typed = String(o?.value ?? "").slice(0, 60);
  let choices: { name: string; value: string }[];
  if (o?.name === "move") {
    const found = typed.trim().length > 1 ? searchFrames(typed, named(t), MOST_CHOICES) : { characters: [], moves: EXAMPLES.map(([c, k]) => exampleMove(c, k)) };
    // Only a character typed so far: their moves, in the page's order.
    const moves = found.moves.length ? found.moves : found.characters.length ? movesOfCharacter(found.characters[0]) : [];
    choices = moves.map((m) => ({ name: `${who(m.who)}: ${moveName(t, m)}`, value: idOf(m) }));
  } else {
    const found = typed.trim() ? searchFrames(typed, named(t)).characters : CHARACTERS.melee.map((c) => c.key);
    choices = found.map((c) => ({ name: who(c), value: c }));
  }
  return { type: 8, data: { choices: choices.slice(0, MOST_CHOICES).map((c) => ({ ...c, name: c.name.slice(0, 100) })) } };
}

/** The move meant: a suggestion picked, or whatever was typed and sent as it is. */
async function findTyped(raw: string, t: Tr): Promise<{ who: string; m: FrameMove } | null> {
  const [c, k] = raw.split("/");
  const direct = k && hasFrameData(c) ? (await frameMoves(c)).find((m) => m.k === k) : undefined;
  if (direct) return { who: c, m: direct };
  const first = searchFrames(raw.slice(0, 60), named(t), 1).moves[0];
  const m = first && (await frameMoves(first.who)).find((x) => x.k === first.k);
  return m ? { who: first.who, m } : null;
}
function findCharacter(raw: string, t: Tr): string | null {
  return hasFrameData(raw) ? raw : (searchFrames(raw.slice(0, 60), named(t)).characters[0] ?? null);
}

type Embed = { title: string; url: string; color: number; description?: string; fields?: { name: string; value: string; inline: boolean }[]; image?: { url: string } };
const card = (embed: Embed) => ({ type: 4, data: { embeds: [embed], allowed_mentions: { parse: [] as string[] } } });
/** Only the person who asked sees it. Their own words are quoted back without Discord's formatting. */
const miss = (t: Tr, raw: string) => ({ type: 4, data: { content: t("frames.none", { q: raw.replace(/[^\p{L}\p{N} .'&-]/gu, "").slice(0, 60) }), flags: 64, allowed_mentions: { parse: [] as string[] } } });
const lines = (all: string[]) => (all.length > MOST_LINES ? [...all.slice(0, MOST_LINES), "…"] : all).join("\n");

/** The move's GIF (app/api/discord/move), its fingerprint in the address so a remade picture is a new one. */
export async function moveGifPath(character: string, key: string): Promise<string | null> {
  const url = pictureUrl(character, await framePictures(character), key);
  return url ? `/api/discord/move/${character}/${key}.gif?h=${new URL(url, "https://x").searchParams.get("h")}` : null;
}

export async function moveAnswer(t: Tr, raw: string): Promise<object> {
  const got = await findTyped(raw, t);
  if (!got) return miss(t, raw);
  const { who: c, m } = got;
  const gif = await moveGifPath(c, m.k);
  const boxes = knockHits(t, m).map((h) => `**${h.name}**: ${[t("frames.angle"), h.angle, "·", t("frames.base"), h.base, "·", t("frames.growth"), h.growth, ...(h.set ? ["·", t("frames.set"), h.set] : [])].join(" ")}`);
  return card({
    title: `${who(c)}: ${moveName(t, m)}`,
    url: page(moveHref(c, m.k)),
    color: COLOR,
    ...(boxes.length ? { description: lines(boxes) } : {}),
    fields: moveFacts(t, m).map((f) => ({ name: f.label, value: f.more ? `${f.text} (${f.more})` : f.text, inline: true })),
    ...(gif ? { image: { url: page(gif) } } : {}),
  });
}

export async function crouchCancelAnswer(t: Tr, raw: string, rawTarget: string): Promise<object> {
  const got = await findTyped(raw, t);
  if (!got) return miss(t, raw);
  const target = findCharacter(rawTarget, t);
  if (!target) return miss(t, rawTarget);
  const weight = FRAME_STATS[target].weight;
  const hits = knockHits(t, got.m).map((h) => `**${h.name}**: ${t("frames.asdi")} ${percentText(t, h, ASDI_DOWN, weight)} · ${t("frames.cc")} ${percentText(t, h, CROUCH_CANCEL, weight)}`);
  return card({
    title: `${who(got.who)}: ${moveName(t, got.m)} → ${who(target)}`,
    url: page(`/frame-data/crouch-cancel?from=${got.who}&to=${target}`),
    color: COLOR,
    description: hits.length ? `${t("frames.calcLine")}\n\n${lines(hits)}` : t("frames.bot.noKnock"),
  });
}

export function characterAnswer(t: Tr, raw: string): object {
  const c = findCharacter(raw, t);
  if (!c) return miss(t, raw);
  const s = FRAME_STATS[c];
  return card({
    title: who(c),
    url: page(`/frame-data/${c}`),
    color: COLOR,
    fields: STAT_ORDER.map((k) => ({ name: t(`frames.st.${k}`), value: k === "wallJump" ? t(s[k] ? "common.yes" : "common.no") : String(Number(s[k].toFixed(3))), inline: true })),
  });
}

/** The answer to one of these commands. */
export async function framesAnswer(i: Interaction, command: string, options: Record<string, string>): Promise<object> {
  const t = say(i);
  if (command === "move") return moveAnswer(t, options.move ?? "");
  if (command === "crouchcancel") return crouchCancelAnswer(t, options.move ?? "", options.target ?? "");
  return characterAnswer(t, options.name ?? "");
}
