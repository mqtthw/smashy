// Works out the numbers of one move for the Melee frame data pages (round 1689) from its chain of actions
// (frameDataMoves.mjs), as players count frames: shared by build-frame-data.mjs and build-frame-pictures.mjs.
//
// Counting (the rules build-moves.mjs settled on, checked against fightcore.gg and SmashWiki):
// - a hitbox made on script frame N is out on frame N, and one cleared on N was last out on N - 1;
// - a move lasts one frame less than its animation (the game plays the first frame the moment it starts), except a
//   tech or a grab, which the game starts a frame earlier in the animation: it lasts the whole animation and its script
//   runs a frame later (Marth's grab: made on 6, out on 7, 30 in all);
// - "free to act" on script frame N: the first frame another action can start is N;
// - in a chain, each later action starts on frame 0 of its animation the frame after the one before runs out.
import { COMMON, NOT, OWN, SPECIALS, THROW_ITEMS } from "./frameDataMoves.mjs";

const HURT = { 1: "invincible", 2: "intangible" };

/** The row an action name points at: "Name", "Name#2" (the second row called that) or "Name@last". */
export function rowOf(acts, ref) {
  const [, name, nth, last] = /^(\w+?)(?:#(\d+)|(@last))?$/.exec(ref);
  const rows = acts.rows.filter((r) => r && r.name === name && r.frames);
  return last ? rows.at(-1) : rows[(nth ? Number(nth) : 1) - 1];
}
const airName = (ref) => ref.replace(/^Special(?!Air)/, "SpecialAir");

/** A chain's parts, each with where it starts: frame `at + local` of the move is frame `local` of the part's animation. */
export function parts(acts, chain, special, late, stuck = 0) {
  let at = (late ? 1 : 0) + stuck;
  // From an offset in the special attributes, where a length may be a whole number or not.
  const length = (v) => (Array.isArray(v) ? (special.int(v[0]) < 1e6 ? special.int(v[0]) : Math.round(special.float(v[0]))) : v);
  const out = [];
  for (const raw of chain) {
    const p = typeof raw === "string" ? { name: raw } : raw;
    if (p.gap !== undefined) {
      const n = special.int(p.gap);
      out.push({ gap: true, at, frames: n, len: n });
      at += n;
      continue;
    }
    const row = rowOf(acts, p.name);
    if (!row) return null;
    const speed = p.speed !== undefined ? special.float(p.speed) || 1 : 1;
    const whole = Math.max(1, Math.ceil(row.frames / speed));
    // `min: null` is one whole turn of its loop.
    const min = p.min === undefined ? undefined : p.min === null ? whole : length(p.min);
    const frames = min ?? length(p.frames) ?? whole;
    out.push({ row, at, frames, len: frames, whole, speed, hold: !!p.hold && min === undefined, min, stop: p.stop });
    at += frames;
  }
  return { list: out, end: at - 1 };
}

/** Every number of a move: its hits by window, its total, when it's free, landing, invincibility and throw. */
export function measure(acts, chain, opts, special) {
  const c = parts(acts, chain, special, opts.late, opts.stuck);
  if (!c) return null;
  const held = c.list.some((p) => p.hold);
  const quickest = !held && c.list.some((p) => p.min !== undefined);
  const events = [];
  for (const p of c.list) {
    if (p.gap) continue;
    for (const e of p.row.events) {
      const f = e.frame / p.speed;
      if (p.stop && f >= p.stop) continue;
      if (f >= p.frames && !(p === c.list.at(-1) && f === p.frames && e.what !== "hitbox")) continue;
      events.push({ ...e, at: Math.max(1, Math.ceil(p.at + f)) });
    }
    // A part's hitboxes go when the next action starts, and so does what makes it safe (fighter.c resets both).
    events.push({ what: "clear", at: p.at + Math.min(p.stop ?? p.frames, p.frames), end: true }, { what: "vulnerable", state: 0, at: p.at + p.frames });
  }
  // A held move's frames are counted from the start of the part they're in: which part, and its first frame.
  const partOf = (f) => {
    const i = c.list.findLastIndex((p) => f >= Math.max(1, p.at));
    return [i, Math.max(1, c.list[i].at) - 1];
  };
  // The hits: on each frame, the boxes out; frames with the same boxes make a window; a clear starts a new hit.
  const windows = [];
  const active = new Map();
  let hit = 0;
  let fresh = false;
  let open = null;
  const byFrame = Map.groupBy(events, (e) => e.at);
  for (let f = 1; f <= c.end; f++) {
    let changed = false;
    for (const e of byFrame.get(f) ?? []) {
      if (e.what === "hitbox" && !e.thrownOnly) {
        if (fresh) hit++;
        fresh = false;
        const { id, damage, angle, growth, set, base, element, ground, air, size } = e;
        const was = active.get(id);
        if (!was || JSON.stringify([was.damage, was.angle, was.growth, was.set, was.base, was.element]) !== JSON.stringify([damage, angle, growth, set, base, element]) || was.gone) changed = true;
        active.set(id, { id, damage, angle, growth, set, base, element, ground, air, size });
      } else if (e.what === "clear" && active.size) {
        active.clear();
        fresh = true;
        changed = true;
      } else if (e.what === "clearOne" && active.delete(e.id)) changed = true;
      else if (e.what === "redamage" && active.has(e.id) && active.get(e.id).damage !== e.damage) {
        active.set(e.id, { ...active.get(e.id), damage: e.damage });
        changed = true;
      }
    }
    if (changed && open) {
      open.to = f - 1;
      windows.push(open);
      open = null;
    }
    if (!open && active.size) open = { from: f, to: f, hit, boxes: [...active.values()].sort((a, b) => a.id - b.id) };
  }
  if (open) windows.push({ ...open, to: c.end });
  if (held) for (const w of windows) [w.part, w.since] = partOf(w.from);
  const free = opts.stuck ? opts.stuck + 1 : events.find((e) => e.what === "free")?.at;
  const throwHit = events.find((e) => e.what === "throw" && e.id === 0);
  const release = events.find((e) => e.what === "release" && e.id === 0)?.at;
  // When it can't be hit: the body's state, or every hurtbox's.
  const safe = [];
  let since = null;
  const set = (at, state) => {
    if (since && since.state !== state) {
      if (at > since.at) safe.push([since.at, at - 1, HURT[since.state]]);
      since = null;
    }
    if (state && !since) since = { at, state };
  };
  for (const e of events) if (["intangible", "vulnerable", "hurtAll"].includes(e.what)) set(e.at, e.state);
  if (since) safe.push([since.at, c.end, HURT[since.state]]);
  if (held) for (const s of safe) s.push(...partOf(s[0]));
  // When it throws something out, and how many times in a throw.
  const shot = opts.shot;
  const shots = !shot
    ? []
    : Array.isArray(shot)
      ? [Math.max(1, c.list[shot[0]].at + shot[1])]
      : events.filter((e) => (shot === "f" ? e.what === "flag2" : e.what === "var" && e.id === Number(shot[1]) && e.value === 1)).map((e) => e.at);
  return { chain: c, shots, held, quickest, windows, total: held || opts.loops ? null : c.end, iasa: free && free <= c.end ? free : null, throwHit, release, safe, events };
}

/** The character's special attributes, read as the game does. */
export function specials(pl) {
  const root = Object.entries(pl.roots).find(([n]) => n.startsWith("ftData"))[1];
  const at = pl.u32(root + 4);
  return { float: (o) => pl.f32(at + o), int: (o) => pl.u32(at + o) };
}

const same = (a, b) => JSON.stringify([a.windows, a.total, a.safe, a.throwHit && [a.throwHit.damage, a.throwHit.angle]]) === JSON.stringify([b.windows, b.total, b.safe, b.throwHit && [b.throwHit.damage, b.throwHit.angle]]);

/**
 * Every move of a character in page order: { key, section, name (specials), note, where ("both", "ground", "air"),
 * m (measure's numbers), chain, opts }. A special that is the same in the air is listed once, as "both".
 */
export function movesOf(who, acts, special) {
  const out = [];
  const own = OWN[who] ?? [];
  for (const [key, section, names, opts = {}] of COMMON) {
    if (NOT[who]?.includes(key)) {
      for (const [k, s, chain] of own) if (k.startsWith(key)) out.push({ key: k, section: s, chain, opts: {} });
      continue;
    }
    const mine = own.find(([k]) => k === key);
    const name = names.find((n) => rowOf(acts, n));
    if (!mine && !name) continue;
    const chain = mine ? mine[2] : opts.then && rowOf(acts, opts.then) ? [name, opts.then] : [name];
    out.push({ key, section, chain, opts });
  }
  for (const [k, s, chain] of own) if (!out.some((m) => m.key === k)) out.splice(out.findLastIndex((m) => m.section === s) + 1, 0, { key: k, section: s, chain, opts: {} });
  for (const m of out) {
    if (THROW_ITEMS[who] && ["bthrow", "uthrow", "dthrow"].includes(m.key)) {
      m.opts = { ...m.opts, shot: "f" };
      m.items = THROW_ITEMS[who];
    }
    m.m = measure(acts, m.chain, m.opts, special);
  }
  const list = out.filter((m) => m.m);
  for (const s of SPECIALS[who]) {
    const opts = { shot: s.shot };
    const ground = measure(acts, s.chain, opts, special);
    const airChain = s.air === false ? null : (s.air ?? s.chain.map((p) => (typeof p === "string" ? airName(p) : p.name ? { ...p, name: airName(p.name) } : p)));
    const air = airChain && measure(acts, airChain, opts, special);
    if (!ground) throw new Error(`${who} ${s.id}: no action ${JSON.stringify(s.chain)}`);
    if (airChain && !air && s.air) throw new Error(`${who} ${s.id}: no action ${JSON.stringify(airChain)}`);
    const base = { section: "special", name: s.name, note: s.note, spec: s, items: s.items, opts };
    if (air && same(ground, air) && !s.airItems) list.push({ ...base, key: s.id, where: "both", chain: s.chain, m: ground });
    else {
      list.push({ ...base, key: s.id, where: "ground", chain: s.chain, m: ground });
      if (air) list.push({ ...base, key: `${s.id}-air`, where: "air", chain: airChain, items: s.airItems ?? s.items, m: air });
    }
  }
  return list;
}
