"use client";
// A character's moves on /frame-data/<character> (round 1689): a filter box, a section each (they fold), and a card a
// move: its still on the frame it first hits, its strip of frames and the numbers players look up. The play button swaps
// the still for the move itself; the card opens its page.
import Link from "next/link";
import { useState } from "react";
import FrameStrip from "@/components/frames/FrameStrip";
import MoveViewer from "@/components/frames/MoveViewer";
import Icon from "@/components/ui/Icon";
import { damageText, FRAME_SECTIONS, GRAB_COLOR, HIT_COLORS, hitSpans, isGrab, moveHref, moveName, spanText, type FrameMove, type FramePictures } from "@/lib/frameData";
import { lCanceled } from "@/lib/frameMath";
import { moveFits } from "@/lib/frameSearch";
import { useT } from "@/lib/i18n/client";

/** The still from the character's shared sheet, cut out with an inner <svg>, its hitboxes drawn over it. */
function Still({ pictures, sheet, move }: { pictures: Pick<FramePictures, "size" | "cells" | "c">; sheet: string; move: FrameMove }) {
  const at = pictures.c[move.k];
  if (!at) return null;
  const [x, y, w, h, left, top, hits = []] = at;
  let [x0, y0, x1, y1] = [left, top, left + w, top + h];
  const balls = hits.map(([hit, bx, by, r]) => [hit, (bx / 10) * pictures.cells, (-by / 10) * pictures.cells, (r / 10) * pictures.cells]);
  for (const [, cx, cy, r] of balls) [x0, y0, x1, y1] = [Math.min(x0, cx - r), Math.min(y0, cy - r), Math.max(x1, cx + r), Math.max(y1, cy + r)];
  // Never closer than this, so a small character looks small.
  const need = Math.max((x1 - x0) * 0.75, y1 - y0, 150) * 1.08;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const grab = isGrab(move);
  return (
    <svg viewBox={`${cx - (need * 4) / 6} ${cy - need / 2} ${(need * 4) / 3} ${need}`} aria-hidden="true" className="fr-still">
      <svg x={left} y={top} width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`}>
        <image href={sheet} width={pictures.size[0]} height={pictures.size[1]} />
      </svg>
      {balls.map(([hit, bx, by, r], i) => {
        const color = grab ? GRAB_COLOR : HIT_COLORS[hit % HIT_COLORS.length];
        return <circle key={i} cx={bx} cy={by} r={r} fill={`${color}66`} stroke={color} strokeWidth={2} />;
      })}
    </svg>
  );
}

/** The two to four numbers looked up most for this kind of move. */
function facts(t: ReturnType<typeof useT>, m: FrameMove): [string, string][] {
  const out: [string, string][] = [];
  const spans = hitSpans(m);
  if (spans.length) out.push([t("frames.hits"), spans.length > 3 ? `${spanText([spans[0][0], spans.at(-1)![1]])}` : spans.map(spanText).join(", ")]);
  else if (m.pa) out.push([t("frames.hits"), m.pa.slice(0, 3).join(", ")]);
  else if (m.v?.length && !m.th) out.push([t("frames.safe"), m.v.map(([a, b]) => spanText([a, b])).join(", ")]);
  if (m.th) out.push([t("frames.release"), `${m.th[6]}`]);
  if (m.f && m.f < (m.t ?? 0)) out.push([t("frames.free"), `${m.f}`]);
  else if (m.t && !m.held) out.push([t("frames.total"), `${m.t}`]);
  const damage = damageText(m);
  if (damage) out.push([t("frames.damage"), damage]);
  if (m.l) out.push([t("frames.lag"), m.ac ? `${m.l} / ${lCanceled(m.l)}` : `${m.l}`]);
  return out.slice(0, 4);
}

export default function MoveCards({ who, moves, pictures, sheet, urls }: { who: string; moves: FrameMove[]; pictures: Pick<FramePictures, "size" | "cells" | "c">; sheet: string; urls: Record<string, string> }) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [on, setOn] = useState<string | null>(null);
  const shown = moves.filter((m) => moveFits({ who, k: m.k, n: m.n, o: m.o, w: m.w }, typed, (x) => moveName(t, x)));
  const sections = FRAME_SECTIONS.map((s) => ({ s, list: shown.filter((m) => m.s === s) })).filter((x) => x.list.length);
  return (
    <>
      <div className="fr-bar">
        <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("frames.filter")} aria-label={t("frames.filter")} className="field min-w-0 flex-1" />
        {!typed.trim() && (
          <nav className="scroll-fade flex gap-2 overflow-x-auto [scrollbar-width:none]" aria-label={t("frames.short")}>
            {sections.map(({ s }) => <a key={s} href={`#${s}`} className="chip shrink-0">{t(`frames.s.${s}`)}</a>)}
          </nav>
        )}
      </div>
      {shown.length === 0 && <p className="text-sm text-muted">{t("frames.none", { q: typed.trim() })}</p>}
      {sections.map(({ s, list }) => (
        <details key={s} id={s} open className="fr-section">
          <summary><h2>{t(`frames.s.${s}`)}</h2><span className="text-meta text-muted">{list.length}</span></summary>
          <ul className="fr-cards">
            {list.map((m) => {
              const name = moveName(t, m);
              const playing = on === m.k && urls[m.k];
              return (
                <li key={m.k} className="fr-card">
                  <div className="fr-shot">
                    {playing ? <MoveViewer small src={urls[m.k]} move={m} name={name} file={m.k} /> : <Still pictures={pictures} sheet={sheet} move={m} />}
                    {urls[m.k] && (
                      <button type="button" onClick={() => setOn(playing ? null : m.k)} aria-label={`${t(playing ? "frames.pause" : "frames.play")}: ${name}`} className="fr-play" data-on={!!playing || undefined}>
                        {playing ? <span aria-hidden="true">❚❚</span> : <Icon name="triangleRight" />}
                      </button>
                    )}
                  </div>
                  <Link href={moveHref(who, m.k)} prefetch={false} className="fr-link">
                    <h3>{name}</h3>
                    <FrameStrip move={m} />
                    <dl>
                      {facts(t, m).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                    </dl>
                  </Link>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </>
  );
}
