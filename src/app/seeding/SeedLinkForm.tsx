"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { answerOffline } from "@/lib/answerOffline";
import { useT } from "@/lib/i18n/client";
import { openSeedingLink, type SeedLinkState } from "@/app/brackets/actions";

/** Paste a start.gg link, land on its seeds by rating. A tournament with several brackets lists them to pick from. */
export default function SeedLinkForm() {
  const t = useT();
  const [link, setLink] = useState("");
  const [state, action, pending] = useActionState(answerOffline(openSeedingLink, (): SeedLinkState => ({ error: t("common.offline") })), {} as SeedLinkState);
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="seed-link" className="font-semibold">{t("browse.seed.paste")}</label>
      <div className="flex gap-2">
        <input
          id="seed-link"
          name="link"
          required
          value={link}
          onChange={(e) => setLink(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "seed-link-error" : undefined}
          inputMode="url"
          placeholder="start.gg/tournament/…"
          className="field min-w-0 flex-1"
        />
        <button disabled={pending} className="btn btn-md btn-primary shrink-0">{pending ? t("browse.brackets.opening") : t("browse.brackets.open")}</button>
      </div>
      {state.error && <p id="seed-link-error" role="alert" className="text-meta text-danger">{state.error}</p>}
      {state.events && (
        <div role="status" className="flex flex-col gap-2 pt-1">
          <p className="text-sm font-semibold">{t("browse.seed.which")}</p>
          <ul className="card divide-y divide-line">
            {state.events.map((e) => (
              <li key={e.id}>
                <Link href={`/brackets/startgg/${e.id}/seeding`} prefetch={false} className="flex items-baseline justify-between gap-3 px-4 py-3 hover:underline">
                  <span className="min-w-0 truncate font-semibold">{e.name}</span>
                  <span className="shrink-0 text-meta text-muted">{e.game}{e.entrants ? ` · ${e.entrants}` : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
