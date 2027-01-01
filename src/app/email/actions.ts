"use server";
// The switch for Smashy's optional emails (round 1697, components/email/EmailSwitch.tsx).
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { addressOf, canEmail, startEmails, stopEmails } from "@/lib/emailReminders";
import { getT } from "@/lib/i18n/server";
import { getVerifiedUserId } from "@/lib/supabase/server";
import { memberId } from "@/lib/viewer";

/** On: says which address they'll go to, since people sign in with ones they don't always read. */
export async function setEmailReminders(on: boolean): Promise<{ error?: string; to?: string }> {
  const userId = await getVerifiedUserId();
  if (!userId) redirect("/signin");
  const t = await getT();
  try {
    if (on !== true) await stopEmails({ userId });
    else {
      if (!canEmail() || !(await memberId(userId))) return { error: t("people.err.couldntSave") };
      const to = await addressOf(userId);
      if (!to) return { error: t("alert.email.noAddress") };
      await startEmails(userId);
      refresh();
      return { to };
    }
  } catch (e) {
    console.error("Saving the email switch failed", e instanceof Error ? e.message : e);
    return { error: t("people.err.couldntSave") };
  }
  refresh();
  return {};
}
