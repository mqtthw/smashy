"use client";
// The crouch cancel calculator (round 1689): one attacker, one target, and the percent from which each of the attacker's
// moves knocks them down, holding down (ASDI down) and from a crouch. The attacker's moves are a small file of their own.
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePercent } from "@/components/frames/Knockdown";
import Hint from "@/components/ui/Hint";
import { CHARACTERS } from "@/lib/characters";
import { FRAME_SECTIONS, knockHits, moveHref, moveName, type FrameMove } from "@/lib/frameData";
import { ASDI_DOWN, CROUCH_CANCEL } from "@/lib/frameMath";
import { useT } from "@/lib/i18n/client";

export default function CrouchCalc({ weights, from, to }: { weights: Record<string, number>; from: string; to: string }) {
  const t = useT();
  const [attacker, setAttacker] = useState(from);
  const [target, setTarget] = useState(to);
  const [got, setGot] = useState<{ who: string; moves: FrameMove[] } | null>(null);
  const { text, controls } = usePercent();
  useEffect(() => {
    let live = true;
    import(`@/lib/frameData/${attacker}.json`).then((m) => live && setGot({ who: attacker, moves: m.default as FrameMove[] })).catch(() => {});
    return () => {
      live = false;
    };
  }, [attacker]);
  const change = (a: string, b: string) => {
    setAttacker(a);
    setTarget(b);
    window.history.replaceState(null, "", `?from=${a}&to=${b}`); // so a link or a reload keeps the pair
  };
  const picker = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-meta text-muted">
      {label}
      <select value={value} onChange={(e) => set(e.target.value)} className="field w-full">
        {[...CHARACTERS.melee].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
      </select>
    </label>
  );
  const rows = (got?.who === attacker ? got.moves : []).flatMap((m) => {
    const hits = knockHits(t, m);
    return hits.map((h, i) => ({ m, h, first: i === 0, of: hits.length }));
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3">
        {picker(t("frames.attacker"), attacker, (v) => change(v, target))}
        {picker(t("frames.target"), target, (v) => change(attacker, v))}
      </div>
      <div className="flex flex-wrap items-end gap-3">{controls}<span className="self-end pb-2"><Hint>{t("frames.downHint")}</Hint></span></div>
      <div className="fr-wide" aria-busy={!rows.length}>
        <table className="grid-table fr-table fr-names">
          <thead><tr><th scope="col">{t("frames.move")}</th><th scope="col">{t("frames.damage")}</th><th scope="col">{t("frames.asdi")}</th><th scope="col">{t("frames.cc")}</th></tr></thead>
          {FRAME_SECTIONS.map((s) => {
            const list = rows.filter((r) => r.m.s === s);
            return list.length > 0 && (
              <tbody key={s}>
                <tr className="fr-divide"><th scope="rowgroup" colSpan={4}>{t(`frames.s.${s}`)}</th></tr>
                {list.map(({ m, h, first, of }) => (
                  <tr key={m.k + h.name}>
                    <th scope="row">{first ? <Link href={moveHref(attacker, m.k)} prefetch={false} className="link">{moveName(t, m)}</Link> : <span className="sr-only">{moveName(t, m)}</span>}{of > 1 && <span className="block text-meta font-normal text-muted">{h.at}</span>}</th>
                    <td>{h.damage}%</td>
                    <td>{text(h, ASDI_DOWN, weights[target])}</td>
                    <td>{text(h, CROUCH_CANCEL, weights[target])}</td>
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}
