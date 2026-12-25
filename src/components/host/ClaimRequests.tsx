"use client";

import Hint from "@/components/ui/Hint";
import Link from "next/link";
import { useState, useTransition } from "react";
import { approveWalkInClaim, declineWalkInClaim } from "@/app/host/actions";
import type { WalkInClaim } from "@/lib/hostedExtras";
import { attempt } from "./attempt";
import { useT } from "@/lib/i18n/client";

/**
 * For the host and co-TOs: members who say a walk-in on the list is them (round 1655). "That's them"
 * makes the walk-in's entry the member's own, for good; "Not them" drops the request.
 */
export default function ClaimRequests({ eventId, claims }: { eventId: string; claims: WalkInClaim[] }) {
  const t = useT();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string }>, ok: string) =>
    start(async () => {
      setNote(null);
      const res = await attempt(fn, t("common.offline"));
      setNote(res.error ? { ok: false, text: res.error } : { ok: true, text: ok });
    });
  if (!claims.length && !note) return null;

  return (
    <section className="card flex flex-col gap-2 p-4" aria-labelledby="walk-in-requests">
      <h2 id="walk-in-requests" className="flex items-center gap-2 font-bold">{t("hostrun.claims.title")}<Hint>{t("hostrun.claims.hint")}</Hint></h2>
      {claims.length > 0 && (
        <ul className="flex flex-col divide-y divide-line card">
          {claims.map((c) => (
            <li key={c.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm">
              {/* On a phone the names get the full width (which walk-in it is must never be cut) and the buttons go below. */}
              <span className="flex min-w-0 flex-1 basis-full flex-col sm:basis-0">
                <Link href={`/u/${c.handle}`} className="truncate font-semibold hover:underline">{c.tag} <span className="font-normal text-muted">@{c.handle}</span></Link>
                <span className="break-words text-muted">{t("hostrun.claims.for", { name: c.walkIn })}</span>
              </span>
              <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => window.confirm(t("hostrun.claims.confirm", { walkIn: c.walkIn, player: c.tag })) && run(() => approveWalkInClaim(eventId, c.userId), t("hostrun.claims.done", { player: c.tag }))}
                  className="btn btn-sm btn-primary"
                >
                  {t("hostrun.claims.yes")}
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => declineWalkInClaim(eventId, c.userId), t("hostrun.claims.declined", { player: c.tag }))} className="btn btn-sm btn-ghost">
                  {t("hostrun.claims.no")}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {note && <p role="status" className={`text-sm ${note.ok ? "text-muted" : "text-danger"}`}>{note.text}</p>}
    </section>
  );
}
