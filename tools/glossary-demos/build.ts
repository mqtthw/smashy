// Demonstrations for the glossary (round 1185, Matthew: "Everything should have something for visual learners ... if
// there isn't a video on SHFFL or JC grab, show an example animation/ demonstration from the game").
//
// Finds each technique in real tournament games from Lunar Melee, by what the game itself recorded on each frame
// (the action state, the L-cancel result, the controller), and writes src/lib/glossaryDemos.data.ts: for each term,
// which game, which frames and which player. The page plays that stretch in Smashy's replay player, loaded through
// Smashy's own replay route when a visitor asks for it. Nothing of the replay is stored here.
//
// The games: every game of the grand finals sets in src/lib/lunarFinals.data.ts (asked of Lunar one set every 2.5
// seconds; each game's file once, kept in the folder given, 3 seconds apart: Lunar's fair use).
//
//   npx tsx tools/glossary-demos/build.ts <a folder to keep the downloaded games in> [most games, default 24]
//
// The action state numbers are the game's own (the same ones public/outlines/melee/replay/*.bin name):
// 18 Turn, 20 Dash, 21 Run, 24 KneeBend (jumpsquat), 27/28 the double jump, 46 the third jab, 47 the rapid jab,
// 233-235 the rolls and the spot dodge, 50 dash attack, 63 up smash, 65-69 the aerials, 70-74 their landings, 178-182 the shield (181 its stun; 182 is how every
// fully pressed shield starts, so it does not show a powershield and none is looked for), 212 grab and 213 pulling the caught player in, 214 dash grab and 215 its pull, 252/253 on the ledge, 35 falling helpless.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { LUNAR_FINALS } from "../../src/lib/lunarFinals.data";
import { BUTTONS, readForWatching, type Track, type Watch } from "../../src/lib/replayWatch";

const dir = process.argv[2];
const MOST = Number(process.argv[3] ?? 24);
if (!dir) throw new Error("Give a folder to keep the downloaded games in.");
mkdirSync(dir, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = { "user-agent": "smashy.gg glossary builder (+https://smashy.gg)", accept: "application/json" };

async function gamesOf(set: string): Promise<string[]> {
  const kept = `${dir}/${set}.json`;
  if (!existsSync(kept)) {
    const r = await fetch(`https://api.lunarmelee.com/api/sets/${set}`, { headers: UA });
    if (!r.ok) return [];
    writeFileSync(kept, await r.text());
    await sleep(2500);
  }
  const json = JSON.parse(readFileSync(kept, "utf8"));
  return (Array.isArray(json?.games) ? json.games : []).map((g: { replayId?: string }) => g?.replayId ?? "").filter((id: string) => /^[0-9a-f]{24}$/.test(id));
}
async function replay(id: string): Promise<ArrayBuffer | null> {
  const kept = `${dir}/${id}.slp`;
  if (!existsSync(kept)) {
    const r = await fetch(`https://api.lunarmelee.com/api/replays/${id}/download`, { headers: { "user-agent": UA["user-agent"] } });
    if (!r.ok) return null;
    writeFileSync(kept, Buffer.from(await r.arrayBuffer()));
    await sleep(3000);
  }
  const b = readFileSync(kept);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

type Found = { replay: string; from: number; to: number; port: number; score: number };
const best: Record<string, Found> = {};
const counts: Record<string, number> = {};
function offer(term: string, id: string, w: Watch, t: Track, from: number, to: number, score: number) {
  counts[term] = (counts[term] ?? 0) + 1;
  const a = Math.max(0, Math.floor(from)), b = Math.min(w.frames - 1, Math.floor(to));
  if (b - a < 40 || b - a > 600) return;
  if (!best[term] || score > best[term].score) best[term] = { replay: id, from: a, to: b, port: t.port, score };
}
/** The first frame at or after `f` where the state isn't `s`. */
const endOf = (t: Track, f: number) => { const s = t.state[f]; let i = f; while (i < t.state.length && t.state[i] === s) i++; return i; };
const AERIAL = (s: number) => s >= 65 && s <= 69;
const AIR_LANDING = (s: number) => s >= 70 && s <= 74;
const hitSoon = (o: Track, f: number, within: number) => { for (let i = f; i < Math.min(o.hitlag.length, f + within); i++) if (o.hitlag[i] > 0 && o.state[i] >= 75 && o.state[i] <= 91) return true; return false; };

function scan(id: string, w: Watch) {
  const mains = w.tracks.filter((t) => !t.follower);
  if (mains.length !== 2) return;
  for (const t of mains) {
    const o = mains.find((x) => x !== t)!;
    const n = w.frames;
    for (let f = 130; f < n - 130; f++) {
      if (!t.present[f] || !o.present[f]) continue;
      const s = t.state[f], p = t.state[f - 1];
      if (s === p) continue; // only where a state starts
      // SHFFL: an aerial from a short jump, falling fast, landed with a successful L-cancel.
      if (AIR_LANDING(s) && AERIAL(p) && t.lc[f] === 1) {
        let k = f - 1;
        while (k > f - 50 && t.state[k] !== 24) k--;
        if (t.state[k] === 24 && f - k <= 34) {
          let fast = 0;
          for (let i = k + 1; i < f; i++) fast = Math.min(fast, t.y[i] - t.y[i - 1]);
          let top = -1e9;
          for (let i = k; i < f; i++) top = Math.max(top, t.y[i] - t.y[k]);
          if (fast <= -2.4 && top < 22) offer("shffl", id, w, t, k - 40, f + 45, (hitSoon(o, k, f - k + 2) ? 10 : 0) + (t.state[k - 1] === 20 || t.state[k - 1] === 21 ? 2 : 0));
        }
      }
      // JC grab: running, the jump's first frames, then the standing grab.
      if (s === 212 && p === 24) {
        let k = f - 1;
        while (t.state[k] === 24) k--;
        if (t.state[k] === 20 || t.state[k] === 21) {
          const e = endOf(t, f);
          offer("jcgrab", id, w, t, k - 45, e + 50, (t.state[e] === 213 ? 10 : 0) + (t.state[k] === 21 ? 2 : 0));
          offer("jumpcancel", id, w, t, k - 45, e + 50, t.state[e] === 213 ? 4 : 0);
        }
      }
      // Jump cancel: running, the jump's first frames, then an up smash.
      if (s === 63 && p === 24) {
        let k = f - 1;
        while (t.state[k] === 24) k--;
        if (t.state[k] === 20 || t.state[k] === 21) offer("jumpcancel", id, w, t, k - 45, endOf(t, f) + 30, hitSoon(o, f, 25) ? 12 : 6);
      }
      // Boost grab: a dash attack cut into a dash grab.
      if (s === 214 && p === 50) offer("boostgrab", id, w, t, f - 60, endOf(t, f) + 45, t.state[endOf(t, f)] === 215 ? 10 : 0);
      // Foxtrot: three dashes the same way with standing between, never the run.
      if (s === 20) {
        let dashes = 1, i = endOf(t, f), ok = true, last = i;
        while (ok && dashes < 4 && i < f + 120) {
          if (t.state[i] === 14 || t.state[i] === 23) { i = endOf(t, i); continue; }
          if (t.state[i] === 20 && t.facing[i] === t.facing[f]) { dashes++; i = endOf(t, i); last = i; continue; }
          ok = false;
        }
        if (dashes >= 3) offer("foxtrot", id, w, t, f - 30, last + 30, dashes);
      }
      // Shieldstun: the longest one; and the shield grab that follows a blocked hit.
      if (s === 181) {
        const e = endOf(t, f);
        offer("shieldstun", id, w, t, f - 50, e + 40, e - f);
        let g = e;
        while (g < e + 6 && t.state[g] !== 212) g++;
        if (t.state[g] === 212 && t.state[e] !== 24) offer("shieldgrab", id, w, t, f - 50, endOf(t, g) + 50, t.state[endOf(t, g)] === 213 ? 10 : 0);
      }
      // Light shield: holding the shield on a half-pressed trigger alone.
      if (s === 179) {
        const e = endOf(t, f);
        let light = 0;
        for (let i = f; i < e; i++) if (!(t.btn[i] & (BUTTONS.l | BUTTONS.r | BUTTONS.z)) && t.trig[i] >= 25 && t.trig[i] <= 75) light++;
        if (e - f >= 25 && light >= (e - f) * 0.9) offer("lightshield", id, w, t, f - 40, e + 30, e - f);
      }
      // Edgehog: on the ledge while the other player falls helpless near it and loses the stock.
      if (s === 252) {
        for (let i = f; i < f + 70; i++) {
          if (t.state[i] !== 252 && t.state[i] !== 253) break;
          if (o.state[i] === 35 && Math.abs(o.x[i] - t.x[i]) < 30 && o.y[i] < t.y[i] + 10) {
            let d = i;
            while (d < i + 110 && o.stocks[d] === o.stocks[i]) d++;
            if (d < i + 110 && o.stocks[d] < o.stocks[i]) offer("edgehog", id, w, t, f - 70, d + 15, 110 - (d - i));
            break;
          }
        }
      }
      // Gentleman: Captain Falcon's third jab without the rapid jabs after it.
      if (s === 46 && t.character === 0) {
        const e = endOf(t, f);
        if (t.state[e] !== 47) offer("gentleman", id, w, t, f - 50, e + 30, hitSoon(o, f, e - f) ? 10 : 0);
      }
      // Intangible: a roll or spot dodge (233-235) while the other player's attack is out right beside them.
      if (s >= 233 && s <= 235) {
        const e = endOf(t, f);
        let through = 0;
        for (let i = f; i < e; i++) if (t.hurt[i] === 2 && o.state[i] >= 44 && o.state[i] <= 69 && Math.abs(o.x[i] - t.x[i]) < 14 && Math.abs(o.y[i] - t.y[i]) < 12) through++;
        if (through >= 4) offer("intangible", id, w, t, f - 50, e + 40, through + (s === 235 ? 5 : 0));
      }
      // Invincible: the flashing after coming back on the platform, with the other player's attacks out beside them.
      if (t.hurt[f] === 1 && t.hurt[f - 1] !== 1) {
        let e = f, tried = 0;
        while (e < n - 1 && t.hurt[e] === 1) { if (o.state[e] >= 44 && o.state[e] <= 69 && Math.abs(o.x[e] - t.x[e]) < 25 && Math.abs(o.y[e] - t.y[e]) < 25) tried++; e++; }
        if (e - f >= 60) offer("invincible", id, w, t, Math.max(f - 20, e - 280), e + 30, tried);
      }
      // DJC: a double jump straight after leaving the ground, cut at once by an aerial.
      if ((s === 27 || s === 28) && [10, 11, 12, 17].includes(t.character)) {
        let k = f - 1;
        while (k > f - 22 && t.state[k] !== 24) k--;
        if (t.state[k] === 24) {
          let a = f;
          while (a < f + 10 && !AERIAL(t.state[a])) a++;
          if (AERIAL(t.state[a])) offer("djc", id, w, t, k - 40, endOf(t, a) + 40, hitSoon(o, a, 20) ? 10 : 1);
        }
      }
    }
    // From the game's own record of punishes: a zero-to-death, a shine spike, a Ken combo.
    for (const e of w.events) {
      if (e.kind !== "punish" || e.attacker !== t.port || !e.killed) continue;
      const hits = e.hits ?? [];
      if (o.percent[e.start - 1] === 0 && hits.length >= 4) offer("zerotodeath", id, w, t, e.start - 45, e.end + 20, hits.length);
      const lastHit = hits.at(-1);
      if (lastHit && t.character === 2 && lastHit.move === 21 && Math.abs(o.x[lastHit.at]) > 60 && o.y[lastHit.at] < 5) offer("shinespike", id, w, t, lastHit.at - 150, e.end + 20, 1);
      // Wall of pain: Jigglypuff's back airs (move 15), three or more hits in a row in one punish.
      if (t.character === 15) {
        let run = 0;
        for (let i = 0; i < hits.length; i++) {
          run = hits[i].move === 15 ? run + 1 : 0;
          if (run >= 3 && (i === hits.length - 1 || hits[i + 1].move !== 15)) offer("wallofpain", id, w, t, hits[i - run + 1].at - 50, hits[i].at + 70, run + (i === hits.length - 1 ? 3 : 0));
        }
      }
      if (lastHit && t.character === 9 && hits.length >= 2 && lastHit.move === 17 && hits.at(-2)!.move === 14) offer("kencombo", id, w, t, hits.at(-2)!.at - 90, e.end + 20, 1);
    }
  }
}

async function main() {
const ids: string[] = [];
for (const list of Object.values(LUNAR_FINALS)) for (const f of list) for (const id of await gamesOf(f.set)) if (!ids.includes(id) && ids.length < MOST) ids.push(id);
let read = 0;
for (const id of ids) {
  const bytes = await replay(id);
  if (!bytes) continue;
  const r = await readForWatching(bytes);
  if (!("watch" in r)) continue;
  read++;
  scan(id, r.watch);
}
console.log(`games read: ${read} of ${ids.length}`);
for (const [term, n] of Object.entries(counts).sort()) console.log(`${term}: ${n} found, kept ${best[term] ? `${best[term].replay} ${best[term].from}-${best[term].to} port ${best[term].port} (score ${best[term].score})` : "none"}`);
// A semi-spike: Fox's Reflector is on SmashWiki's list of Melee's semi-spikes, so the shine spike shows one.
  if (best.shinespike) best.semispike = best.shinespike;
  const out = Object.fromEntries(Object.entries(best).sort().map(([term, b]) => [term, { replay: b.replay, from: b.from, to: b.to, port: b.port }]));
writeFileSync("src/lib/glossaryDemos.data.ts", `// Made by tools/glossary-demos/build.ts: where each glossary term is shown in a real tournament game on Lunar Melee
// (the game's id there, the frames counted from the replay's first, and the port of the player doing it).
// Don't edit by hand: run the tool again.
export type TermDemo = { replay: string; from: number; to: number; port: number };
export const TERM_DEMOS: Partial<Record<string, TermDemo>> = ${JSON.stringify(out, null, 1)};
`);
}
main().catch((e) => { console.error(e); process.exit(1); });
