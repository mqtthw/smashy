"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { GAME_KEYS, GAMES } from "@/lib/games";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { SUGGESTION_KINDS, type SuggestionKind } from "@/lib/suggestionForm";
import { hitSpark } from "@/lib/hitSpark";
import { sendSuggestion, type HelpState } from "./actions";
import { PICK_KIND } from "./KindLink";

const KIND_LABEL: Record<SuggestionKind, MessageKey> = {
  resource: "ui.help.kind.resource",
  local: "ui.help.kind.local",
  history: "ui.help.kind.history",
  feedback: "ui.help.kind.feedback",
};
const DETAILS_LABEL: Record<SuggestionKind, MessageKey> = {
  resource: "ui.help.details.resource",
  local: "ui.help.details.local",
  history: "ui.help.details.history",
  feedback: "ui.help.details.feedback",
};
const ERROR: Record<NonNullable<HelpState["error"]>, MessageKey> = {
  kind: "ui.help.err.failed",
  link: "ui.help.err.link",
  needLink: "ui.help.err.needLink",
  needDetails: "ui.help.err.needDetails",
  tooLong: "ui.help.err.tooLong",
  tooMany: "ui.help.err.tooMany",
  failed: "ui.help.err.failed",
};

/** One form for every kind of suggestion; the fields change with the kind picked. */
export default function HelpForm({ initialKind }: { initialKind: SuggestionKind }) {
  const t = useT();
  const [kind, setKind] = useState<SuggestionKind>(initialKind);
  const [round, setRound] = useState(0); // "Send another" starts a fresh form
  // `action` is only for a form sent before the page's scripts are ready. After that `send` does it, so an error (or no
  // connection) keeps what was typed: React empties a form it sends itself (round 1625).
  const [early, action] = useActionState<HelpState, FormData>(sendSuggestion, {});
  const [answer, setAnswer] = useState<HelpState | null>(null);
  const [pending, startSending] = useTransition();
  const state = answer ?? early;
  const [dismissed, setDismissed] = useState<HelpState | null>(null); // the "thanks" already closed
  const sent = state.sent && state !== dismissed;
  const formRef = useRef<HTMLFormElement>(null);
  const thanksRef = useRef<HTMLDivElement>(null);
  const badField = state.error === "link" || state.error === "needLink" ? "link" : state.error === "needDetails" || state.error === "tooLong" ? "details" : null;

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startSending(async () => {
      const result = await sendSuggestion({}, form).catch((): HelpState => ({ error: "failed" }));
      setAnswer(result);
    });
  }

  // "Tell us" on a card above picks its kind here (KindLink), keeping anything already written.
  useEffect(() => {
    const pick = (e: Event) => {
      const picked = (e as CustomEvent<SuggestionKind>).detail;
      setKind(picked);
      if (thanksRef.current) {
        setDismissed(state);
        setRound((r) => r + 1);
      } else formRef.current?.querySelectorAll<HTMLElement>("button[aria-pressed]")[SUGGESTION_KINDS.indexOf(picked)]?.focus({ preventScroll: true });
    };
    window.addEventListener(PICK_KIND, pick);
    return () => window.removeEventListener(PICK_KIND, pick);
  }, [state]);

  // Keep the keyboard's place: on the thanks once it's sent, on the box an error is about, on the new form after "Send another".
  useEffect(() => {
    if (!sent) return;
    thanksRef.current?.focus();
    hitSpark(thanksRef.current?.firstElementChild, { big: true });
  }, [sent]);
  useEffect(() => {
    if (badField) formRef.current?.querySelector<HTMLElement>(`[name="${badField}"]`)?.focus();
  }, [state, badField]);
  useEffect(() => {
    if (round > 0) formRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }, [round]);

  if (sent) {
    return (
      <div ref={thanksRef} tabIndex={-1} className="card rise flex flex-col gap-3 p-4 text-sm outline-none" role="status">
        <p className="self-start font-semibold">{t("ui.help.thanks")}</p>
        <button
          type="button"
          className="btn btn-md btn-outline self-start"
          onClick={() => {
            setDismissed(state);
            setRound(round + 1);
          }}
        >
          {t("ui.help.another")}
        </button>
      </div>
    );
  }

  return (
    <form key={round} ref={formRef} action={action} onSubmit={send} className="card flex flex-col gap-3 p-4 text-sm">
      <input type="hidden" name="kind" value={kind} />
      <div role="group" aria-label={t("ui.help.formTitle")} className="flex flex-wrap gap-2">
        {SUGGESTION_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className="chip"
          >
            {t(KIND_LABEL[k])}
          </button>
        ))}
      </div>

      {kind !== "feedback" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            {t("ui.help.game")}
            <select name="game" defaultValue="" className="field">
              <option value="">{t("ui.help.anyGame")}</option>
              {GAME_KEYS.map((g) => (
                <option key={g} value={g}>{GAMES[g].short}</option>
              ))}
            </select>
          </label>
          {kind === "resource" && (
            <label className="flex flex-col gap-1">
              {t("ui.help.character")}
              <input name="character" maxLength={60} className="field" />
            </label>
          )}
        </div>
      )}

      <label className="flex flex-col gap-1">
        {t(kind === "resource" ? "ui.help.link" : "ui.help.linkOptional")}
        <input name="link" type="text" inputMode="url" required={kind === "resource"} maxLength={500} placeholder="https://" aria-invalid={badField === "link" || undefined} aria-describedby={badField === "link" ? "help-error" : undefined} className="field" />
      </label>

      <label className="flex flex-col gap-1">
        {t(DETAILS_LABEL[kind])}
        <textarea name="details" rows={4} maxLength={2000} required={kind !== "resource"} aria-invalid={badField === "details" || undefined} aria-describedby={badField === "details" ? "help-error" : undefined} className="field" />
      </label>

      <label className="flex flex-col gap-1">
        {t("ui.help.contact")}
        <input name="contact" maxLength={200} autoComplete="email" className="field" />
        <span className="text-meta text-muted">{t("ui.help.contactNote")}</span>
      </label>

      {/* For bots only: hidden from people and screen readers. */}
      <div aria-hidden="true" className="hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {state.error && !pending && <p id="help-error" role="alert" className="text-danger">{t(ERROR[state.error])}</p>}
      <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-md btn-primary self-start">
        {pending ? t("ui.help.sending") : t("ui.help.submit")}
      </button>
    </form>
  );
}
