"use client";
// Everyone's weight, speeds and jumps side by side (round 1689), sorted by whichever heading is pressed.
import Link from "next/link";
import { useState } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import { characterName } from "@/lib/characters";
import { STAT_ORDER, type FrameStats } from "@/lib/frameData";
import { useT } from "@/lib/i18n/client";

const num = (v: number) => `${Math.round(v * 1000) / 1000}`;

export default function CastTable({ stats }: { stats: Record<string, FrameStats> }) {
  const t = useT();
  const [by, setBy] = useState<{ key: keyof FrameStats | "name"; up: boolean }>({ key: "weight", up: false });
  const rows = Object.entries(stats).map(([who, s]) => ({ who, name: characterName("melee", who) ?? who, s }));
  rows.sort((a, b) => {
    const d = by.key === "name" ? a.name.localeCompare(b.name) : Number(a.s[by.key]) - Number(b.s[by.key]);
    return (by.up ? d : -d) || a.name.localeCompare(b.name);
  });
  const head = (key: keyof FrameStats | "name", label: string) => (
    <th key={key} scope="col" aria-sort={by.key === key ? (by.up ? "ascending" : "descending") : undefined}>
      <button type="button" title={t("frames.sortBy", { what: label })} onClick={() => setBy({ key, up: by.key === key ? !by.up : key === "name" })}>{label}{by.key === key ? (by.up ? " ▴" : " ▾") : ""}</button>
    </th>
  );
  return (
    <div className="fr-wide">
      <table className="grid-table fr-table fr-names">
        <thead><tr>{head("name", t("frames.pick"))}{STAT_ORDER.map((k) => head(k, t(`frames.st.${k}`)))}</tr></thead>
        <tbody>
          {rows.map(({ who, name, s }) => (
            <tr key={who}>
              <th scope="row"><Link href={`/frame-data/${who}`} className="flex items-center gap-2"><CharacterIcon game="melee" character={who} size={20} />{name}</Link></th>
              {STAT_ORDER.map((k) => <td key={k}>{k === "wallJump" ? t(s[k] ? "common.yes" : "common.no") : num(s[k])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
