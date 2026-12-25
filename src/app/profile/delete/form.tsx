"use client";

import { useActionState } from "react";
import { deleteMyAccount, type DeleteState } from "./actions";
import { clearDrafts } from "@/lib/chatOutbox";
import { answerOffline } from "@/lib/answerOffline";
import { keepValuesOnSubmit } from "@/lib/forms";
import { useT } from "@/lib/i18n/client";

export default function DeleteAccountForm({ handle }: { handle: string }) {
  const t = useT();
  // Round 1659: wrapped, so a sign-in check or a connection that fails comes back as a line to show. Thrown, it replaced
  // the page with the error page, and what was typed here was gone.
  const [state, action, pending] = useActionState<DeleteState, FormData>(answerOffline(deleteMyAccount, () => ({ error: t("common.offline") })), {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        clearDrafts(); // unsent chat words don't outlive the account on this computer
        keepValuesOnSubmit(action)(e);
      }}
      className="form-panel"
    >
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("people.delete.confirm")} <span className="break-all font-mono">{handle}</span></span>
        <input name="confirm" required autoComplete="off" autoCapitalize="none" spellCheck={false} className="field" />
      </label>
      <button disabled={pending} aria-busy={pending} className="btn btn-md btn-danger self-start">
        {pending ? t("people.delete.deleting") : t("people.delete.button")}
      </button>
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
    </form>
  );
}
