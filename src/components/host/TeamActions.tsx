"use client";

import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useState, useTransition } from "react";
import { attempt } from "./attempt";
import { useLanded } from "./useLanded";
import { checkInHostedTeam, joinHostedTeam, leaveHostedTeam } from "@/app/host/actions";
import { useT } from "@/lib/i18n/client";
import { signInPath } from "@/lib/returnTo";

/**
 * Doubles: sign up as a team (you and a partner), check the team in, or leave. The partner is typed
 * as "@handle" (someone on Smashy: they're told, and can leave) or as a plain name (no account).
 */
export default function TeamActions({
  eventId,
  signedIn,
  team,
  checkedIn,
  canJoin,
  canWithdraw,
  checkInOpen,
  full,
  asHost = false,
}: {
  eventId: string;
  signedIn: boolean;
  team: string | null; // the name of the team you're on ("You / Partner"), if any
  checkedIn: boolean;
  canJoin: boolean; // sign-ups open
  canWithdraw: boolean; // until the bracket starts
  checkInOpen: boolean;
  full: boolean;
  asHost?: boolean; // running this event: the form is for playing in it too
}) {
  const t = useT();
  const [partner, setPartner] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { box, expect } = useLanded(`${team}:${checkedIn}`);
  const run = (fn: () => Promise<{ error?: string }>, yes = false) =>
    start(async () => {
      setError(null);
      expect(yes ? "yes" : "quiet");
      const res = await attempt(fn, t("common.offline"));
      if (res.error) {
        expect(null);
        setError(res.error);
      } else setPartner("");
    });

  if (!signedIn) {
    return canJoin ? <Link prefetch={false} href={signInPath(`/host/${eventId}`)} className="btn btn-lg btn-primary">{t("entering.signInToEnter")}</Link> : null;
  }
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-2 outline-none">
      {!team && canJoin && (
        <form
          className="card flex flex-col gap-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (partner.trim()) run(() => joinHostedTeam(eventId, partner), true);
          }}
        >
          <label htmlFor="team-partner" className="font-semibold">
            {asHost ? t("entering.teamSignUpAsHost") : t("entering.teamSignUp")}
          </label>
          <p className="text-meta text-muted">
            {t("entering.teamHelpBefore")} <b>{t("entering.teamHelpHandle")}</b> {t("entering.teamHelpAfter")}
          </p>
          <div className="flex gap-2">
            <input
              id="team-partner"
              value={partner}
              onChange={(e) => setPartner(e.target.value)}
              maxLength={32}
              placeholder={t("entering.partnerPlaceholder")}
              autoComplete="off"
              className="field min-w-0 flex-1"
            />
            <button type="submit" disabled={pending || full || !partner.trim()} className="btn btn-md btn-primary">
              {full ? t("entering.eventFull") : pending ? t("entering.signingUp") : t("entering.signUp")}
            </button>
          </div>
        </form>
      )}
      {team && checkInOpen && !checkedIn && (
        <button type="button" disabled={pending} onClick={() => run(() => checkInHostedTeam(eventId), true)} className="btn btn-lg btn-primary">
          {pending ? t("entering.checkingIn") : t("entering.checkTeamIn")}
        </button>
      )}
      {team && (
        <div className="flex flex-wrap items-center gap-x-4 text-sm">
          <span data-landed className="min-w-0 text-lg font-bold wrap-anywhere">
            <Icon name="check" /> {checkedIn ? t("entering.teamCheckedIn", { team }) : t("entering.teamSignedUp", { team })}
          </span>
          {canWithdraw && (
            <button
              type="button"
              disabled={pending}
              onClick={() => window.confirm(t("entering.leaveTeamConfirm")) && run(() => leaveHostedTeam(eventId))}
              className="py-2 text-muted underline"
            >
              {t("entering.leaveTeam")}
            </button>
          )}
        </div>
      )}
      {checkedIn && canWithdraw && <p className="-mt-1 text-sm text-muted">{t("entering.checkedInNext")}</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
