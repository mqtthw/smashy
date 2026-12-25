"use client";

import { useActionState, useState } from "react";
import { answerOffline } from "@/lib/answerOffline";
import { openBracketLink } from "./actions";
import { useT } from "@/lib/i18n/client";

export default function OpenLinkForm() {
  const t = useT();
  // Kept by hand: a form empties itself after sending, and a mistyped link was gone with the error (round 1625).
  const [link, setLink] = useState("");
  // Round 1659: with no connection the reason shows under the box; the whole page used to turn into the error page.
  const [state, action, pending] = useActionState(answerOffline(openBracketLink, () => ({ error: t("common.offline") })), {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="bracket-link" className="font-semibold">{t("browse.events.openAnyBracket")}</label>
      <div className="flex gap-2">
        <input
          id="bracket-link"
          name="link"
          required
          value={link}
          onChange={(e) => setLink(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "bracket-link-error" : undefined}
          inputMode="url"
          placeholder={t("browse.brackets.pastePlaceholder")}
          className="field min-w-0 flex-1"
        />
        <button disabled={pending} className="btn btn-md btn-primary shrink-0">{pending ? t("browse.brackets.opening") : t("browse.brackets.open")}</button>
      </div>
      {state.error && <p id="bracket-link-error" role="alert" className="text-meta text-danger">{state.error}</p>}
    </form>
  );
}
