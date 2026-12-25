"use client";

import Hint from "@/components/ui/Hint";
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useState, useTransition } from "react";
import { cancelWalkInClaim, claimWalkIn } from "@/app/host/actions";
import { attempt } from "./attempt";
import { useLanded } from "./useLanded";
import { useT } from "@/lib/i18n/client";
import { signInPath } from "@/lib/returnTo";

/**
 * "That walk-in is me" (round 1655). A walk-in is a name the host typed or brought in from start.gg.
 * A member who is that person asks for it here; when the host says yes, the entry becomes their own
 * (sets, result, reporting from their phone). Shown to people who aren't in the event themselves.
 */
export default function WalkInClaim({
  eventId,
  signedIn,
  walkIns,
  asked,
  match,
}: {
  eventId: string;
  signedIn: boolean;
  walkIns: { id: string; tag: string }[]; // the event's walk-ins, in list order
  asked: string | null; // the walk-in I already asked for (waiting on the host)
  match: string | null; // a walk-in with my own tag: offered first
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { box, expect } = useLanded(asked ?? "");
  const run = (fn: () => Promise<{ error?: string }>, yes = false) =>
    start(async () => {
      setError(null);
      expect(yes ? "yes" : "quiet");
      const res = await attempt(fn, t("common.offline"));
      if (res.error) {
        expect(null);
        setError(res.error);
      } else setOpen(false);
    });
  const nameOf = (id: string | null) => walkIns.find((w) => w.id === id)?.tag ?? null;
  const askedName = nameOf(asked);
  const matchName = nameOf(match);

  if (!signedIn) {
    return (
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {t("entering.claim.ask")}
        <Link prefetch={false} href={signInPath(`/host/${eventId}`)} className="link">{t("entering.claim.signIn")}</Link>
        <Hint>{t("entering.claim.hint")}</Hint>
      </p>
    );
  }
  return (
    <div ref={box} tabIndex={-1} id="claim" className="flex flex-col gap-2 text-sm outline-none">
      {askedName ? (
        <p className="flex flex-wrap items-center gap-x-3">
          <span data-landed className="font-semibold"><Icon name="clock" /> {t("entering.claim.waiting", { name: askedName })}</span>
          <button type="button" disabled={pending} onClick={() => run(() => cancelWalkInClaim(eventId))} className="tap-over py-2 text-muted underline">
            {t("common.cancel")}
          </button>
        </p>
      ) : open ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pick) run(() => claimWalkIn(eventId, pick), true);
          }}
        >
          <label className="flex min-w-0 flex-1 basis-full flex-col gap-1 sm:basis-48">
            <span className="font-semibold">{t("entering.claim.pick")}</span>
            <select value={pick} onChange={(e) => setPick(e.target.value)} className="field py-1.5" autoFocus>
              <option value="">{t("entering.claim.choose")}</option>
              {walkIns.map((w) => <option key={w.id} value={w.id}>{w.tag}</option>)}
            </select>
          </label>
          <button type="submit" disabled={pending || !pick} className="btn btn-sm btn-primary">{pending ? t("entering.claim.sending") : t("entering.claim.send")}</button>
          <button type="button" disabled={pending} onClick={() => setOpen(false)} className="btn btn-sm btn-ghost">{t("common.cancel")}</button>
        </form>
      ) : matchName ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{t("entering.claim.match", { name: matchName })}</span>
          <button type="button" disabled={pending} onClick={() => run(() => claimWalkIn(eventId, match!), true)} className="btn btn-sm btn-primary">
            {pending ? t("entering.claim.sending") : t("entering.claim.yes")}
          </button>
          {walkIns.length > 1 && (
            <button type="button" disabled={pending} onClick={() => setOpen(true)} className="tap-over py-2 text-muted underline">{t("entering.claim.other")}</button>
          )}
          <Hint>{t("entering.claim.hint")}</Hint>
        </p>
      ) : (
        <p className="flex flex-wrap items-center gap-x-2 text-muted">
          {t("entering.claim.ask")}
          <button type="button" onClick={() => setOpen(true)} className="tap-over py-2 font-semibold text-foreground underline">{t("entering.claim.open")}</button>
          <Hint>{t("entering.claim.hint")}</Hint>
        </p>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>
  );
}
