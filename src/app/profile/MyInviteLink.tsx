"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { showToast } from "@/components/ui/Toaster";
import { hitSpark } from "@/lib/hitSpark";
import InviteQR from "@/components/InviteQR";
import { useT } from "@/lib/i18n/client";

const noop = () => () => {};

/**
 * Your personal invite link (round 1593): share it, and each player who joins through it and sets up
 * a profile counts on your profile. Shown when sign-ups are open; the private beta shows MyInvites.
 */
export default function MyInviteLink({ code, joined }: { code: string; joined: string[] }) {
  const t = useT();
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const link = `${origin}/invite/${code}`;
  // Copying can fail (Safari after a wait, no clipboard access): the link is on screen anyway.
  const copy = (button: Element) =>
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(link))
      .then(() => {
        hitSpark(button);
        showToast(t("people.invites.copied"));
      })
      .catch(() => showToast(t("people.invites.copyFailed", { link })));
  return (
    <section aria-labelledby="my-invite-link" className="flex flex-col gap-2">
      <h2 id="my-invite-link" className="text-meta font-semibold uppercase tracking-wide text-muted">{t("people.invites.title")}</h2>
      <p className="text-sm text-muted">{t("people.invites.linkBody")}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="break-all font-mono">{origin ? link.replace(/^https?:\/\//, "") : `/invite/${code}`}</span>
        <button type="button" onClick={(e) => copy(e.currentTarget)} className="btn btn-sm btn-outline">{t("people.invites.copyLink")}</button>
        <InviteQR code={code} anyone />
      </div>
      {joined.length === 0 ? (
        <p className="text-sm text-muted">{t("people.invites.noneYet")}</p>
      ) : (
        <p className="text-sm">
          <b>{t("people.invites.joinedCount", { n: joined.length })}</b>{" "}
          <span className="text-muted">
            {joined.map((h, i) => (
              <span key={h}>{i > 0 && ", "}<Link href={`/u/${h}`} className="hover:underline">@{h}</Link></span>
            ))}
          </span>
        </p>
      )}
    </section>
  );
}
