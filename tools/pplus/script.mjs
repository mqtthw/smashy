// Reads a Project+ move's script: its hit windows, when the fighter can act again, and what the pictures need.
// build-frames.mjs has the rules and how each was checked.
// Smashy's move keys, in the Melee data's order, and Project+'s name for each. A smash also has a start animation.
export const MOVES = {
  jab: ["Attack11"], dashAttack: ["AttackDash"], ftilt: ["AttackS3S"], utilt: ["AttackHi3"], dtilt: ["AttackLw3"],
  fsmash: ["AttackS4S", "AttackS4Start"], usmash: ["AttackHi4", "AttackHi4Start"], dsmash: ["AttackLw4", "AttackLw4Start"],
  nair: ["AttackAirN"], fair: ["AttackAirF"], bair: ["AttackAirB"], uair: ["AttackAirHi"], dair: ["AttackAirLw"],
  grab: ["Catch"], dashGrab: ["CatchDash"],
};
const EPS = 1e-6;

/**
 * Walks one script. `takeIf` picks which side of every "if" is taken. Returns the hit windows in real frames, the
 * frame the fighter can act again (null without one), and a function giving the real frame an animation frame falls
 * on after the script's last wait; or a string saying why it can't be read. For the pictures: each window also says
 * which bone its hitbox rides, its size and its place from the bone (`vague` when one of those is a variable), and
 * `animAt` gives the animation frame showing on a real frame, and `looks` lists the script's changes to which parts
 * of the model show ([from real frame, switch, group]; fighter.mjs openMoveset `parts`).
 */
export function walk(ms, start, takeIf) {
  const { D, dataSize, u32, external } = ms;
  let anim = 0, real = 0, speed = 1, iasa = null, steps = 0, bad = null, over = false;
  const active = new Map(); const spans = []; const marks = [{ real: 0, anim: 0, speed: 1 }]; const looks = []; const arts = [];
  // The real frame the clock is on: the first one by which the animation has got that far (a speed change can land
  // between two frames; Sheik's up air and up smash do, and come out as Melee's this way).
  const now = () => Math.ceil(real - EPS);
  const close = (id) => { const a = active.get(id); if (!a) return; active.delete(id); const to = now(); if (to >= a.from) spans.push({ ...a, to }); };
  const advance = (to) => { if (to > anim) { real += (to - anim) / speed; anim = to; } };
  const valid = (p) => p > 0 && p + 8 <= dataSize;
  // Skips from just after an "if" (or an "else") to its matching else / end, whichever comes first at this depth.
  const skipTo = (p, stopAtElse) => {
    for (let depth = 0; valid(p); p += 8) {
      const mod = D[p], id = D[p + 1];
      if (mod === 0 && id === 0) return -1;
      if (mod !== 0) continue;
      if (id === 0x0a) depth++;
      else if (id === 0x0f) { if (depth === 0) return p; depth--; }
      else if (id === 0x0e && depth === 0 && stopAtElse) return p;
    }
    return -1;
  };
  const run = (p, depth) => {
    const loops = [];
    for (; valid(p) && !bad && !over; p += 8) {
      if (++steps > 4000) { bad = "a script that doesn't end"; return; }
      const mod = D[p], id = D[p + 1], n = D[p + 2], po = u32(p + 4);
      if (mod === 0 && id === 0) return;
      if (n && !(po > 0 && po + n * 8 <= dataSize)) { bad = "a script that can't be followed"; return; }
      const type = (j) => u32(po + j * 8), val = (j) => D.readInt32BE(po + j * 8 + 4);
      const num = (j) => (type(j) === 1 ? val(j) / 60000 : type(j) === 0 ? val(j) : NaN);
      if (mod === 0) {
        if (id === 1 || id === 2) {
          if (!n) continue;
          if (Number.isNaN(num(0))) { bad = "a wait that is a variable"; return; }
          advance(id === 1 ? anim + num(0) : num(0));
        } else if (id === 4) {
          if (Number.isNaN(num(0))) { bad = "a loop count that is a variable"; return; }
          loops.push({ at: p, left: num(0) });
        } else if (id === 5) {
          const loop = loops[loops.length - 1];
          if (!loop) continue;
          if (loop.left < 0) { over = true; return; } // loops for ever: nothing after it is reached
          if (--loop.left > 0) p = loop.at; else loops.pop();
        } else if (id === 7 || id === 9) {
          if (n >= 1 && external.has(po + 4)) continue; // one of the routines every fighter shares: not in this file
          if (n < 1 || type(0) !== 2 || depth > 6) { bad = "a jump that can't be followed"; return; }
          run(u32(po + 4), depth + 1);
          if (id === 9) return;
        } else if (id === 8) return;
        else if (id === 0x0a) {
          if (!takeIf) { const q = skipTo(p + 8, true); if (q < 0) { bad = "an if that doesn't end"; return; } p = q; } // lands on the else (its body runs) or the end
        } else if (id === 0x0b || id === 0x0c) continue; // "and" / "or": more of the same question
        else if (id === 0x0d || id === 0x0e) {
          // Reached by running: the side before it was taken, so the rest of the block is skipped. (When walking the
          // "else" side, skipTo lands ON an else, and the loop's step moves past it into its body.)
          const q = skipTo(p + 8, false); if (q < 0) { bad = "an if that doesn't end"; return; } p = q;
        } else if (id === 0x0f) continue;
        else { bad = "a flow command that isn't known"; return; }
      } else if (mod === 4 && id === 7) {
        if (!n || !(num(0) > 0)) { bad = "an animation speed that is a variable"; return; }
        speed = num(0);
        marks.push({ real, anim, speed });
      } else if (mod === 6 && (id === 0 || id === 0x15 || id === 0x0a)) {
        const grab = id === 0x0a;
        if (type(0) !== 0 || (!grab && type(1) !== 0)) { bad = "a hit whose numbers are variables"; return; }
        const hid = (grab ? 1000 : 0) + (val(0) & 0xff);
        const from = now() + 1;
        const was = active.get(hid);
        // Made again while still out: the same hit carrying on, with its damage changed.
        if (was) { active.delete(hid); if (from - 1 >= was.from) spans.push({ ...was, to: from - 1 }); }
        // A hitbox: bone and number, damage ... size, then its place from the bone. A grab's: number, bone, size, place.
        const shape = (grab ? [2, 3, 4, 5] : [5, 6, 7, 8]).map(num);
        active.set(hid, { from, damage: grab ? 0 : val(1), grab, bone: grab ? val(1) : val(0) >>> 16, size: shape[0], off: shape.slice(1), vague: shape.some(Number.isNaN) || (grab && type(1) !== 0) });
      } else if (mod === 6 && id === 3) { if (type(0) !== 0) { bad = "a hit whose numbers are variables"; return; } close(val(0) & 0xff); }
      else if (mod === 6 && id === 4) { for (const hid of [...active.keys()]) if (hid < 1000) close(hid); }
      else if (mod === 6 && id === 0x0d) { for (const hid of [...active.keys()]) if (hid >= 1000) close(hid); }
      // The things a move brings out ("articles": a grapple beam, a whip): made (10-00), put away (10-03), shown or hidden (10-05).
      else if (mod === 0x10 && (id === 0 || id === 3) && n >= 1 && type(0) === 0) arts.push([now() + 1, id === 0 ? "on" : "off", val(0)]);
      else if (mod === 0x10 && id === 5 && n >= 2 && type(0) === 0) arts.push([now() + 1, val(1) ? "show" : "hide", val(0)]);
      else if (mod === 0x0b && id === 0 && n >= 2 && type(0) === 0 && type(1) === 0) looks.push([now() + 1, val(0), val(1)]);
      else if (mod === 0x64 && id === 0 && iasa === null) iasa = now();
    }
  };
  run(start, 0);
  const realAt = (frame) => Math.ceil(real + Math.max(0, frame - anim) / speed - EPS);
  if (bad) return bad;
  const animAt = (frame) => { let m = marks[0]; for (const k of marks) if (k.real <= frame - 1 + EPS) m = k; return m.anim + (frame - 1 - m.real) * m.speed; };
  return { spans, open: [...active.values()], iasa, realAt, animAt, looks, arts };
}

/**
 * One move from its script and animation lengths: `total`, `hits` ([first frame, last frame, damage] each), and for
 * the pictures `boxes` (every hitbox's window, bone and shape) and `shows(frame)`: the animation and its frame showing
 * on a real frame, and `looks`: the script's changes to which parts of the model show ([from frame, switch,
 * group]), and `arts`: when the things it brings out are made, put away, shown and hidden ([frame, "on" | "off" |
 * "show" | "hide", article number]). Or a string: why it is left out.
 */
export function readMove(ms, lengths, [sub, startSub]) {
  const idx = ms.subNames.indexOf(sub);
  if (idx < 0) return "no such move";
  if (lengths[sub] === undefined) return "no animation length";
  const walks = [true, false].map((takeIf) => walk(ms, ms.script(idx), takeIf));
  for (const w of walks) if (typeof w === "string") return w;
  const shaped = walks.map((w) => {
    const end = w.realAt(lengths[sub] - 1);
    const total = w.iasa ?? end;
    const boxes = [...w.spans, ...w.open.map((a) => ({ ...a, to: Math.min(end, total) }))].filter((s) => s.to >= s.from);
    const spans = boxes.map((s) => [s.from, s.to, s.damage]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    // Hits that touch or overlap are one hit, with the strongest damage (as Smashy's Melee data has them).
    const hits = [];
    for (const s of spans) { const last = hits[hits.length - 1]; if (last && s[0] <= last[1] + 1) { last[1] = Math.max(last[1], s[1]); last[2] = Math.max(last[2], s[2]); } else hits.push([...s]); }
    return { total, hits, boxes, end };
  });
  if (JSON.stringify([shaped[0].total, shaped[0].hits]) !== JSON.stringify([shaped[1].total, shaped[1].hits])) return "its frames depend on an if";
  let { total, hits, boxes, end } = shaped[0];
  let lead = 0, startWalk = null, looks = walks[0].looks, arts = walks[0].arts;
  if (!hits.length) return "no hitbox of its own";
  if (startSub) {
    const sIdx = ms.subNames.indexOf(startSub);
    if (sIdx < 0 || lengths[startSub] === undefined) return "no smash start animation";
    const s = walk(ms, ms.script(sIdx), true);
    if (typeof s === "string") return s;
    lead = s.realAt(lengths[startSub] - 1); startWalk = s;
    looks = [...s.looks, ...looks.map(([f, sw, g]) => [f + lead, sw, g])];
    arts = [...s.arts, ...arts.map(([f, what, n]) => [f + lead, what, n])];
    total += lead; end += lead; hits = hits.map(([a, b, d]) => [a + lead, b + lead, d]); boxes = boxes.map((x) => ({ ...x, from: x.from + lead, to: x.to + lead }));
  }
  if (hits[0][0] < 1 || hits[hits.length - 1][1] > total + 60 || total > 200) return "frames out of range";
  const shows = (frame) => (frame <= lead ? { sub: startSub, frame: Math.min(lengths[startSub] - 1, startWalk.animAt(frame)) } : { sub, frame: Math.min(lengths[sub] - 1, walks[0].animAt(frame - lead)) });
  return { total, hits, boxes, end, shows, looks, arts };
}
