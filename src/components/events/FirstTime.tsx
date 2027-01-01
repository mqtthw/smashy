// "First time?" on a local's page (a weekly's since round 1621, a city's since 1684, any small tournament's since 1698).
// The skill gap is what keeps people from a first or second local (Matthew's own story, round 1621).
import Link from "next/link";
import type { MessageKey } from "@/lib/i18n/core";

export default function FirstTime({ t, goal = true }: { t: (key: MessageKey) => string; goal?: boolean }) {
  return (
    <section className="card p-4">
      <h2 className="mb-2 font-bold">{t("browse.weekly.first")}</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm marker:text-muted">
        <li>{t("people.new.local.s2")}</li>
        <li>{t("browse.weekly.first.fee")}</li>
        <li>{t("browse.weekly.first.normal")}</li>
        {goal && <li>{t("browse.weekly.first.goal")}</li>}
      </ul>
      <Link href="/new#first-local" className="mt-2 inline-block text-sm text-brand">{t("browse.weekly.first.more")}</Link>
    </section>
  );
}
