// Replay clips (round 1043, Matthew: "allow users to create clips from a replay and be able to post them to the feed,
// save them"): a stretch of a Slippi replay, at most 30 seconds, kept as the replay player's own data (where each
// character is, what they're doing, their controller), not as a video. So a clip plays in the replay player anywhere
// on Smashy, sharp at any size, frame by frame, with inputs, and is small (a 20-second singles clip is about 30 KB):
// no video processing and almost no storage. Packed in the browser, checked again on the server when it's saved.
import type { ReplayEvent, Track, Watch, WatchItem } from "./replayWatch";

/** The longest clip: 30 seconds of game (60 frames a second). */
export const MAX_CLIP_FRAMES = 1800;
/** The shortest: half a second. */
export const MIN_CLIP_FRAMES = 30;
/** At most this many characters in a clip (four players and their Nanas). */
const MAX_TRACKS = 8;
/** The most a packed clip can be (base64 text), well above a real 30-second doubles clip. */
export const MAX_CLIP_TEXT = 600_000;
// 2 (round 1049): hitlag, hurtbox and L-cancel added, and each item's speed and charge. No version-1 clips were ever saved on the live site.
const VERSION = 2;
/** Bytes an item takes: kind, place, speed (x 16 each), charge. */
const ITEM = 11;

/** What a clip card shows before the clip itself loads. */
export type ClipPlayer = { port: number; name: string; kind: number; colour: number };
export type ClipSummary = { stage: string; seconds: number; players: ClipPlayer[] };

/** The port colour a track is drawn in (red, blue, yellow, green); teams by team. */
export const colourOf = (t: Pick<Track, "team" | "port">) => (t.team !== null ? ([0, 1, 3][t.team] ?? 0) : (t.port - 1) % 4);

/** Frames `from` to `to` (both kept, counting from the replay's first frame) as a replay of their own. */
export function sliceWatch(w: Watch, from: number, to: number): Watch {
  const a = Math.max(0, Math.min(w.frames - 1, Math.floor(from)));
  const b = Math.max(a, Math.min(w.frames - 1, Math.floor(to)));
  const cut = <T extends { slice(a: number, b: number): T }>(x: T) => x.slice(a, b + 1);
  const tracks = w.tracks
    .map((t): Track => ({
      ...t,
      kind: cut(t.kind), x: cut(t.x), y: cut(t.y), facing: cut(t.facing), state: cut(t.state), counter: cut(t.counter), percent: cut(t.percent),
      stocks: cut(t.stocks), shield: cut(t.shield), present: cut(t.present), jx: cut(t.jx), jy: cut(t.jy), cx: cut(t.cx), cy: cut(t.cy), trig: cut(t.trig), btn: cut(t.btn),
      hitlag: cut(t.hitlag), hurt: cut(t.hurt), lc: cut(t.lc), launch: cut(t.launch),
    }))
    .filter((t) => t.present.some((v) => v));
  const events = w.events.flatMap((e): ReplayEvent[] =>
    e.kind === "punish"
      ? e.end >= a && e.start <= b ? [{ ...e, start: Math.max(0, e.start - a), end: Math.min(b, e.end) - a, hits: e.hits?.filter((h) => h.at >= a && h.at <= b).map((h) => ({ ...h, at: h.at - a })) }] : []
      : e.at >= a && e.at <= b ? [{ ...e, at: e.at - a }] : [],
  );
  const fod = w.fod ? { left: w.fod.left.slice(a, b + 1), right: w.fod.right.slice(a, b + 1) } : null;
  const quakes = (w.quakes ?? []).filter(([at]) => at >= a - 21 && at <= b).map(([at, size]) => [at - a, size] as [number, number]);
  // Pokémon Stadium's transformations (round 1121), counted from the clip's first frame.
  const stadium = w.stadium ? w.stadium.map((c) => ({ ...c, f4: c.f4 - a, f5: c.f5 - a, f6: c.f6 - a })) : null;
  return { ...w, firstFrame: w.firstFrame + a, frames: b - a + 1, tracks, items: w.items.slice(a, b + 1), events, fod, quakes, stadium };
}

/** The card's summary of a clip. */
export function clipSummary(w: Watch): ClipSummary {
  return {
    stage: w.stageName,
    seconds: Math.round((w.frames / 60) * 10) / 10,
    players: w.tracks.filter((t) => !t.follower).map((t) => ({ port: t.port, name: t.name, kind: t.kind[t.present.indexOf(1)] ?? 0, colour: colourOf(t) })),
  };
}

/** Each frame's numbers, in the order they're packed: [name, kind, scale] (ints: the value times the scale). */
const FIELDS = [
  ["kind", "u8", 1], ["x", "i16", 16], ["y", "i16", 16], ["facing", "i8", 1], ["state", "u16", 1], ["counter", "i16", 4], ["percent", "u16", 10],
  ["stocks", "u8", 1], ["shield", "u8", 4], ["present", "u8", 1], ["jx", "i8", 1], ["jy", "i8", 1], ["cx", "i8", 1], ["cy", "i8", 1], ["trig", "u8", 1], ["btn", "u16", 1],
  ["hitlag", "u8", 1], ["hurt", "u8", 1], ["lc", "u8", 1],
] as const;
type Field = (typeof FIELDS)[number][0];
const SIZE = { u8: 1, i8: 1, u16: 2, i16: 2 } as const;
const LIMIT = { u8: [0, 255], i8: [-128, 127], u16: [0, 65535], i16: [-32768, 32767] } as const;
const ARRAY = {
  kind: Uint8Array, x: Float32Array, y: Float32Array, facing: Int8Array, state: Uint16Array, counter: Float32Array, percent: Float32Array,
  stocks: Uint8Array, shield: Float32Array, present: Uint8Array, jx: Int8Array, jy: Int8Array, cx: Int8Array, cy: Int8Array, trig: Uint8Array, btn: Uint16Array,
  hitlag: Uint8Array, hurt: Uint8Array, lc: Uint8Array,
} as const;

type Head = {
  v: number;
  stageId: number;
  stage: string | null;
  stageName: string;
  firstFrame: number;
  frames: number;
  clockStart: number | null;
  tracks: (Pick<Track, "port" | "name" | "code" | "follower" | "team"> & Partial<Pick<Track, "character" | "costume">>)[];
  events: Watch["events"];
  /** Fountain's platform heights where they change: [frame, left, right]. */
  fod?: [number, number, number][];
  quakes?: [number, number][];
  /** Pokémon Stadium's transformations (round 1121): [from, to, f4, f5, f6]. */
  stadium?: [number, number, number, number, number][];
};

/** A clip as bytes (before compressing): a u32 header length, a JSON header, each track's fields, then the items. */
export function packClip(w: Watch): Uint8Array {
  const n = w.frames;
  const head: Head = {
    v: VERSION, stageId: w.stageId, stage: w.stage, stageName: w.stageName, firstFrame: w.firstFrame, frames: n, clockStart: w.clockStart,
    tracks: w.tracks.map((t) => ({ port: t.port, name: t.name.slice(0, 40), code: t.code?.slice(0, 20) ?? null, follower: t.follower, team: t.team, character: t.character, costume: t.costume })),
    events: w.events,
    ...(w.fod ? { fod: fodChanges(w.fod) } : {}),
    ...(w.quakes?.length ? { quakes: w.quakes } : {}),
    ...(w.stadium?.length ? { stadium: w.stadium.map((c) => [c.from, c.to, c.f4, c.f5, c.f6] as [number, number, number, number, number]) } : {}),
  };
  const headBytes = new TextEncoder().encode(JSON.stringify(head));
  const perFrame = FIELDS.reduce((sum, [, type]) => sum + SIZE[type], 0);
  const itemBytes = w.items.reduce((sum, list) => sum + 1 + Math.min(255, list.length) * ITEM, 0);
  const out = new Uint8Array(4 + headBytes.length + w.tracks.length * n * perFrame + itemBytes);
  const view = new DataView(out.buffer);
  view.setUint32(0, headBytes.length, true);
  out.set(headBytes, 4);
  let p = 4 + headBytes.length;
  for (const t of w.tracks) {
    for (const [name, type, scale] of FIELDS) {
      const src = t[name as Field];
      const [lo, hi] = LIMIT[type];
      for (let i = 0; i < n; i++) {
        const v = Math.max(lo, Math.min(hi, Math.round((src[i] ?? 0) * scale)));
        if (type === "u8") view.setUint8(p, v);
        else if (type === "i8") view.setInt8(p, v);
        else if (type === "u16") view.setUint16(p, v, true);
        else view.setInt16(p, v, true);
        p += SIZE[type];
      }
    }
  }
  for (const list of w.items) {
    const some = list.slice(0, 255);
    view.setUint8(p, some.length);
    p += 1;
    const i16 = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v * 16)));
    for (const it of some) {
      view.setUint16(p, Math.max(0, Math.min(65535, it.type)), true);
      view.setInt16(p + 2, i16(it.x), true);
      view.setInt16(p + 4, i16(it.y), true);
      view.setInt16(p + 6, i16(it.vx), true);
      view.setInt16(p + 8, i16(it.vy), true);
      view.setUint8(p + 10, Math.round(Math.max(0, Math.min(1, it.charge)) * 255));
      p += ITEM;
    }
  }
  return out;
}

/** Bytes back into a clip; throws when they aren't a clip (or not one this code can play). */
export function unpackClip(bytes: Uint8Array): Watch {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headLen = view.getUint32(0, true);
  if (headLen <= 0 || headLen > 200_000 || 4 + headLen > bytes.length) throw new Error("not a clip"); // room for Fountain's platform heights
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headLen))) as Head;
  const n = head.frames;
  if (head.v !== VERSION || !Number.isInteger(n) || n < 1 || n > MAX_CLIP_FRAMES) throw new Error("not a clip");
  if (!Array.isArray(head.tracks) || head.tracks.length < 1 || head.tracks.length > MAX_TRACKS) throw new Error("not a clip");
  let p = 4 + headLen;
  const need = (k: number) => {
    if (p + k > bytes.length) throw new Error("not a clip");
  };
  const tracks: Track[] = head.tracks.map((h) => {
    const t = {
      port: Number(h.port) || 1, name: String(h.name ?? "").slice(0, 40), code: h.code ? String(h.code).slice(0, 20) : null, follower: !!h.follower,
      team: typeof h.team === "number" ? h.team : null,
      // Clips saved before round 1045 don't say: the HUD then shows the first costume of the character's stock icon.
      character: typeof h.character === "number" ? Math.max(0, Math.min(32, Math.floor(h.character))) : -1,
      costume: typeof h.costume === "number" ? Math.max(0, Math.min(5, Math.floor(h.costume))) : 0,
    } as Track;
    for (const [name, type, scale] of FIELDS) {
      const arr = new ARRAY[name as Field](n);
      need(n * SIZE[type]);
      for (let i = 0; i < n; i++) {
        const v = type === "u8" ? view.getUint8(p) : type === "i8" ? view.getInt8(p) : type === "u16" ? view.getUint16(p, true) : view.getInt16(p, true);
        arr[i] = v / scale;
        p += SIZE[type];
      }
      (t as Record<Field, unknown>)[name as Field] = arr;
    }
    return t;
  });
  const items: WatchItem[][] = [];
  for (let i = 0; i < n; i++) {
    need(1);
    const k = view.getUint8(p);
    p += 1;
    need(k * ITEM);
    const list: WatchItem[] = [];
    for (let j = 0; j < k; j++) {
      list.push({ type: view.getUint16(p, true), x: view.getInt16(p + 2, true) / 16, y: view.getInt16(p + 4, true) / 16, vx: view.getInt16(p + 6, true) / 16, vy: view.getInt16(p + 8, true) / 16, charge: view.getUint8(p + 10) / 255 });
      p += ITEM;
    }
    items.push(list);
  }
  if (p !== bytes.length) throw new Error("not a clip");
  const events = Array.isArray(head.events) ? head.events.filter((e) => e && (e.kind === "punish" || e.kind === "stock")).slice(0, 200) : [];
  return {
    stageId: Number(head.stageId) || -1, stage: typeof head.stage === "string" ? head.stage : null, stageName: String(head.stageName ?? "").slice(0, 60),
    firstFrame: Number(head.firstFrame) || 0, frames: n, tracks, items, clockStart: typeof head.clockStart === "number" ? head.clockStart : null, events,
    fod: Array.isArray(head.fod) ? fodFromChanges(head.fod, n) : null,
    quakes: Array.isArray(head.quakes) ? head.quakes.filter((q): q is [number, number] => Array.isArray(q) && Number.isInteger(q[0]) && [1, 2, 3].includes(q[1])) : [],
    stadium: Array.isArray(head.stadium)
      ? head.stadium
          .filter((c): c is [number, number, number, number, number] => Array.isArray(c) && c.length === 5 && c.every(Number.isInteger))
          .slice(0, 50)
          .map(([from, to, f4, f5, f6]) => ({ from, to, f4, f5, f6 }))
      : null,
  };
}

/** Fountain's heights as the frames where they change (to 0.05 of a unit), and back. */
function fodChanges(fod: NonNullable<Watch["fod"]>): [number, number, number][] {
  const out: [number, number, number][] = [];
  const r = (v: number) => Math.round(v * 20) / 20;
  for (let i = 0; i < fod.left.length; i++) {
    const last = out[out.length - 1];
    if (!last || last[1] !== r(fod.left[i]) || last[2] !== r(fod.right[i])) out.push([i, r(fod.left[i]), r(fod.right[i])]);
  }
  return out;
}
function fodFromChanges(list: unknown[], n: number): NonNullable<Watch["fod"]> {
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rows = list.filter((x): x is [number, number, number] => Array.isArray(x) && x.length === 3 && x.every((v) => typeof v === "number")).slice(0, 4000);
  let k = 0;
  let [l, r] = rows[0] ? [rows[0][1], rows[0][2]] : [20, 28];
  for (let i = 0; i < n; i++) {
    while (k < rows.length && rows[k][0] <= i) {
      [, l, r] = rows[k];
      k++;
    }
    left[i] = l;
    right[i] = r;
  }
  return { left, right };
}

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** A clip as text to store: packed, gzipped, base64. */
export async function encodeClip(w: Watch): Promise<string> {
  return toBase64(await through(packClip(w), new CompressionStream("gzip")));
}

/** Stored text back into a clip; throws when it isn't one. */
export async function decodeClip(text: string): Promise<Watch> {
  if (typeof text !== "string" || !text || text.length > MAX_CLIP_TEXT || !/^[A-Za-z0-9+/]+=*$/.test(text)) throw new Error("not a clip");
  const unzipped = await through(fromBase64(text), new DecompressionStream("gzip"));
  if (unzipped.length > 4_000_000) throw new Error("not a clip");
  return unpackClip(unzipped);
}
