"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

export type NameRow = { href: string; name: string; place: string | null; walkIn: boolean };

/** Everyone in a bracket, each name leading to that player's own page. A box to narrow it down when the list is long. */
export default function FindName({ rows }: { rows: NameRow[] }) {
  const t = useT();
  const [q, setQ] = useState("");
  const want = q.trim().toLowerCase();
  const shown = want ? rows.filter((r) => r.name.toLowerCase().includes(want)) : rows;
  return (
    <div className="flex flex-col gap-3">
      {rows.length > 10 && (
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("event.run.search")} aria-label={t("event.run.search")} className="field" autoComplete="off" />
      )}
      {shown.length ? (
        <ol className="card divide-y divide-line">
          {shown.map((r) => (
            <li key={r.href}>
              <Link href={r.href} prefetch={false} rel="nofollow" className="flex items-center gap-3 px-4 py-3 hover:bg-surface">
                {r.place && <span className="w-12 shrink-0 font-mono text-sm tabular-nums text-muted">{r.place}</span>}
                <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
                {r.walkIn && <span className="badge shrink-0 border border-line text-muted">{t("event.walkIn")}</span>}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p role="status" className="text-sm text-muted">{t("event.run.noName", { name: q.trim() })}</p>
      )}
    </div>
  );
}
