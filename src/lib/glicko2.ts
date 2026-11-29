// Glicko-2 player ratings (round 1055, docs/luckystats-parity-plan.md R1): the public method by Mark Glickman
// (glicko.net/glicko/glicko2.pdf). Each player has a rating, a rating deviation (how unsure the rating is) and a
// volatility (how erratic their results are). Sets are grouped into rating periods (a week, lib/ratingsFill.ts); in a
// period every player is updated once from all their sets, against their opponents' ratings at the start of it.
// Plain maths, so it can be tested against the paper's worked example.

export type Glicko = { rating: number; rd: number; vol: number };
/** A new player: rating 1500, very unsure (350), the paper's suggested volatility. */
export const NEW_PLAYER: Glicko = { rating: 1500, rd: 350, vol: 0.06 };
/** How much volatility can change from period to period (the paper suggests 0.3 to 1.2). */
export const TAU = 0.5;
/** Rating deviation stays between these: no one is ever "certain", and an absent player drifts back to unsure. */
export const RD_MIN = 45;
export const RD_MAX = 350;

const SCALE = 173.7178;
const EPSILON = 0.000001;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const expected = (mu: number, muJ: number, phiJ: number) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));
const clampRd = (rd: number) => Math.min(RD_MAX, Math.max(RD_MIN, rd));

/** A player who sat out `periods` rating periods: same rating, less sure (step 6 of the paper, once per period). */
export function idle(p: Glicko, periods: number): Glicko {
  if (periods <= 0) return p;
  const phi = p.rd / SCALE;
  return { ...p, rd: clampRd(Math.sqrt(phi * phi + periods * p.vol * p.vol) * SCALE) };
}

/** The chance (0 to 1) that `a` beats `b` in a set, from their ratings and how sure they are. */
export function winChance(a: Glicko, b: Glicko): number {
  const phi = Math.sqrt((a.rd / SCALE) ** 2 + (b.rd / SCALE) ** 2);
  return expected((a.rating - 1500) / SCALE, (b.rating - 1500) / SCALE, phi);
}

/**
 * One player's rating after a period in which they played `results` (each against an opponent's rating at the start
 * of the period; `score` 1 for a set won, 0 for a set lost). With no results, only their deviation grows (`idle`).
 */
export function update(p: Glicko, results: { opp: Glicko; score: number }[]): Glicko {
  if (!results.length) return idle(p, 1);
  const mu = (p.rating - 1500) / SCALE;
  const phi = p.rd / SCALE;
  let vInv = 0;
  let deltaSum = 0;
  for (const { opp, score } of results) {
    const muJ = (opp.rating - 1500) / SCALE;
    const phiJ = opp.rd / SCALE;
    const e = expected(mu, muJ, phiJ);
    const gj = g(phiJ);
    vInv += gj * gj * e * (1 - e);
    deltaSum += gj * (score - e);
  }
  const v = 1 / vInv;
  const delta = v * deltaSum;
  // The new volatility (step 5, the Illinois method).
  const a = Math.log(p.vol * p.vol);
  const f = (x: number) => {
    const ex = Math.exp(x);
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  for (let n = 0; Math.abs(B - A) > EPSILON && n < 100; n++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else fA /= 2;
    B = C;
    fB = fC;
  }
  const vol = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + vol * vol);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * deltaSum;
  return { rating: muNew * SCALE + 1500, rd: clampRd(phiNew * SCALE), vol };
}
