"use client";
// "Add your birthday" on your own profile, for members who skipped it at sign-up.
import { useActionState } from "react";
import BirthdateFields from "@/components/BirthdateFields";
import { answerOffline } from "@/lib/answerOffline";
import { keepValuesOnSubmit } from "@/lib/forms";
import { useT } from "@/lib/i18n/client";
import { addBirthdate, type BirthdayState } from "@/app/profile/birthday-actions";

/**
 * `next`: the page to come back to after saving (default: the profile). `title`/`body`: wording for that page,
 * already in the reader's language (passed from the server, so the browser needn't carry those phrases).
 */
export default function AddBirthday({ currentYear, next, title, body }: { currentYear: number; next?: string; title?: string; body?: string }) {
  const t = useT();
  // Round 1659: wrapped, so a sign-in check or a connection that fails comes back as a line to show. Thrown, it replaced
  // the page with the error page, and what was typed here was gone.
  const [state, action, pending] = useActionState<BirthdayState, FormData>(answerOffline(addBirthdate, () => ({ error: t("common.offline") })), {});
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="card flex flex-col gap-3 p-4">
      {next && <input type="hidden" name="next" value={next} />}
      <h2 className="font-semibold">{title ?? t("people.birthday.addTitle")}</h2>
      <p className="text-sm text-muted">{body ?? t("people.birthday.addBody")}</p>
      <BirthdateFields currentYear={currentYear} />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <button disabled={pending} aria-busy={pending} className="btn btn-md btn-inverse self-start">{pending ? t("common.saving") : t("people.birthday.save")}</button>
      <p className="text-meta text-muted">{t("people.birthday.adultTip")}</p>
    </form>
  );
}
