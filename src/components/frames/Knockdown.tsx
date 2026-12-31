"use client";
// From what percent hits knock down someone holding down (round 1689; lib/frameMath.ts): the controls a move's page and
// the crouch cancel calculator share, and the move page's table of one move against everyone.
import { useState } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import Hint from "@/components/ui/Hint";
import { characterName } from "@/lib/characters";
import { percentText } from "@/lib/frameFacts";
import { ASDI_DOWN, CROUCH_CANCEL, percentFor, SAKURAI, SAKURAI_CROUCHED, STALE_SLOTS, staleness, type Hit } from "@/lib/frameMath";
import { useT } from "@/lib/i18n/client";

export type NamedHit = Hit & { name: string; angle: number };

export function usePercent() {
  const t = useT();
  const [slots, setSlots] = useState<number[]>([]);
  const [whole, setWhole] = useState(true);
  const stale = staleness(slots);
  const text = (hit: Hit, units: number, weight: number, zero?: string) => percentText(t, hit, units, weight, { stale, exact: !whole, zero });
  const controls = (
    <>
      <fieldset className="fr-stale">
        <legend className="flex items-center gap-1 text-meta text-muted">{t("frames.stale")} <Hint>{t("frames.staleHint")}</Hint></legend>
        {Array.from({ length: STALE_SLOTS }, (_, i) => (
          <button key={i} type="button" aria-pressed={slots.includes(i)} aria-label={t("frames.staleAt", { n: i + 1 })} onClick={() => setSlots(slots.includes(i) ? slots.filter((s) => s !== i) : [...slots, i])} className="chip">{i + 1}</button>
        ))}
      </fieldset>
      <button type="button" aria-pressed={whole} onClick={() => setWhole(!whole)} className="chip self-end">{t("frames.round")}</button>
    </>
  );
  return { text, controls, stale };
}

export default function Knockdown({ hits, weights }: { hits: NamedHit[]; weights: Record<string, number> }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const [byName, setByName] = useState(false);
  const { text, controls, stale } = usePercent();
  const hit = hits[at];
  const rows = Object.entries(weights).map(([who, weight]) => ({ who, weight, name: characterName("melee", who) ?? who }));
  rows.sort((a, b) => (byName ? 0 : b.weight - a.weight) || a.name.localeCompare(b.name));
  // Only worth two columns where someone is hit flat at all.
  const flat = hit.angle === 361 && rows.some((r) => percentFor(hit, SAKURAI_CROUCHED, r.weight, stale) !== 0);
  return (
    <section aria-labelledby="down" className="card flex flex-col gap-3 p-4">
      <h2 id="down" className="flex items-center gap-2 font-bold">{t("frames.down")} <Hint><span>{t("frames.downHint")}</span>{flat && <span>{t("frames.sakuraiHint")}</span>}</Hint></h2>
      {hits.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("frames.boxes")}>
          {hits.map((h, i) => <button key={h.name} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className="chip">{h.name}</button>)}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3">
        {controls}
        <button type="button" aria-pressed={byName} onClick={() => setByName(!byName)} className="chip self-end">{t("frames.sortName")}</button>
      </div>
      <div className="fr-wide">
        <table className="grid-table fr-table fr-names">
          <thead>
            {flat && <tr><td /><th scope="colgroup" colSpan={2}>{t("frames.down")}</th><th scope="colgroup" colSpan={2}>{t("frames.sakurai")}</th></tr>}
            <tr><th scope="col">{t("frames.target")}</th><th scope="col">{t("frames.asdi")}</th><th scope="col">{t("frames.cc")}</th>{flat && <><th scope="col">{t("frames.standing")}</th><th scope="col">{t("frames.crouching")}</th></>}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.who}>
                <th scope="row"><span className="flex items-center gap-2"><CharacterIcon game="melee" character={r.who} size={20} />{r.name}</span></th>
                <td>{text(hit, ASDI_DOWN, r.weight)}</td>
                <td>{text(hit, CROUCH_CANCEL, r.weight)}</td>
                {flat && <><td>{text(hit, SAKURAI, r.weight, "0%")}</td><td>{text(hit, SAKURAI_CROUCHED, r.weight, "0%")}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
