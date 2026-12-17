"use client";
// On the Replays page: put the games just read into the practice log (round 1275). One entry per day; days already
// added are skipped, so pressing it twice adds nothing.
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { replaySessions } from "@/lib/practiceReplays";
import { importSessions, usePractice } from "@/lib/practiceStore";
import type { ReplayGame } from "@/lib/slippiStats";

export default function ReplayToPractice({ games, me }: { games: ReplayGame[]; me: string }) {
  const t = useT();
  const p = usePractice();
  const [done, setDone] = useState<null | { added: number; skipped: number } | "failed">(null);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const list = replaySessions(games, me, { routine: t("practice.replays.routine"), games: t("practice.games.title"), lcancel: t("practice.replays.lcancel") });
    const known = new Set(p.sessions.map((s) => s.id));
    const added = list.filter((s) => !known.has(s.id)).length;
    const ok = await importSessions(list);
    setDone(ok ? { added, skipped: list.length - added } : "failed");
    setBusy(false);
  };
  return (
    <section aria-labelledby="to-practice" className="card flex flex-col gap-2 p-4">
      <h2 id="to-practice" className="font-bold">{t("practice.replays.title")}</h2>
      <p className="text-sm text-muted">{t("practice.replays.body")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-sm btn-primary" disabled={busy || !p.ready} onClick={add}>{t("practice.replays.add")}</button>
        {done && done !== "failed" && (
          <p className="text-sm" role="status">
            {t("practice.replays.added", { n: done.added })}
            {done.skipped > 0 && ` ${t("practice.replays.skipped", { n: done.skipped })}`}{" "}
            <Link href="/practice#log" className="link">{t("practice.replays.open")}</Link>
          </p>
        )}
        {done === "failed" && <p className="text-sm text-danger" role="alert">{t("practice.saveError")}</p>}
      </div>
    </section>
  );
}
