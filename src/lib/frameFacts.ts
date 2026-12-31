// A move's numbers as lines of text (round 1690): what its page's "Frames" card and the Discord bot's /move both show.
import { damageText, GRAB_ELEMENT, hitSpans, spanText, type FrameMove } from "./frameData";
import { lCanceled, percentFor, shieldstun, type Hit } from "./frameMath";
import type { MessageKey, Values } from "./i18n/base";

type T = (key: MessageKey, values?: Values) => string;
/** `more` is said quietly after it; `hint` explains it (behind a "?" on the page). */
export type Fact = { label: string; text: string; more?: string; hint?: string };

/** Every number that isn't about one hitbox. */
export function moveFacts(t: T, m: FrameMove): Fact[] {
  const out: Fact[] = [];
  const spans = hitSpans(m);
  if (spans.length) out.push({ label: t("frames.hits"), text: m.h!.some((w) => w.p) ? m.h!.map((w) => (w.p ? t("frames.fromHold", { a: spanText([w.a - w.p[1] + 1, w.b - w.p[1] + 1]) }) : spanText([w.a, w.b]))).join(", ") : spans.map(spanText).join(", ") });
  if (m.th) out.push({ label: t("frames.release"), text: `${m.th[6]}` });
  if (m.t) out.push({ label: t("frames.total"), text: `${m.t}`, ...(m.q ? { more: t("frames.quickest") } : {}) });
  else if (m.held) out.push({ label: t("frames.total"), text: t("frames.heldTotal") });
  if (m.f) out.push({ label: t("frames.free"), text: `${m.f}` });
  if (m.l) out.push({ label: t("frames.lag"), text: m.ac ? t("frames.lagShort", { n: m.l, l: lCanceled(m.l) }) : `${m.l}` });
  if (m.ac && (m.ac[0] || m.ac[1])) out.push({ label: t("frames.auto"), text: m.ac[0] > 1 ? t("frames.autoText", { a: m.ac[0], b: m.ac[1] - 1 }) : t("frames.autoLate", { b: m.ac[1] - 1 }) });
  const stun = [...new Set((m.h ?? []).flatMap((w) => w.x0.filter((b) => b[6] !== GRAB_ELEMENT && b[1] > 0).map((b) => shieldstun(b[1]))))].sort((a, b) => a - b);
  if (stun.length) out.push({ label: t("frames.shield"), text: stun.length > 1 ? `${stun[0]}–${stun.at(-1)}` : `${stun[0]}` });
  const damage = damageText(m);
  if (damage) out.push({ label: t("frames.damage"), text: damage });
  if (m.v?.length) out.push({ label: t("frames.safe"), text: m.v.map(([a, b, soft]) => `${spanText([a, b])} (${t(soft ? "frames.soft" : "frames.hard")})`).join(", "), hint: t("frames.safeHint") });
  return out;
}

/** "87%", "Always" or "Never": the percent a hit reaches `units` of knockback, as a whole number unless `exact`. */
export function percentText(t: T, hit: Hit, units: number, weight: number, { stale = 1, exact = false, zero = t("frames.always") } = {}): string {
  const p = percentFor(hit, units, weight, stale);
  return p === null ? t("frames.never") : p === 0 ? zero : `${exact ? p.toFixed(2) : Math.ceil(p - 1e-9)}%`;
}
