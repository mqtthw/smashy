// Support Smashy (round 1540, Matthew: "We should have an faq & donate page"). Donations go through Ko-fi
// (Matthew's choice, 2026-12-12; KOFI_URL in lib/contact.ts). The donating part shows on the website only:
// inside the store apps only the free ways to help are shown, since Apple's and Google's rules limit
// payment links in apps. No perks are promised: donations pay the hosting bills, nothing else.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import WebOnly from "@/components/WebOnly";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { DISCORD_INVITE, KOFI_URL } from "@/lib/contact";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { pageMeta } from "@/lib/siteMeta";

export const metadata = pageMeta(
  "Support Smashy",
  "Smashy is free and has no ads. Donations help pay its hosting bills.",
);

async function Donate() {
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <LangProvider lang={lang}>
      <PageHeader title={t("ui.donate.title")} />
      <WebOnly>
        <section className="card flex flex-col gap-3 p-4">
          <p>{t("ui.donate.intro")}</p>
          {KOFI_URL ? (
            <>
              <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="btn btn-md btn-primary btn-hero self-start">
                {t("ui.donate.kofi")} <Icon name="external" />
              </a>
              <p className="text-meta text-muted">{t("ui.donate.kofiNote")}</p>
            </>
          ) : (
            <p className="font-semibold">{t("ui.donate.soon")}</p>
          )}
          <ul className="flex list-disc flex-col gap-1 pl-5 text-meta text-muted">
            <li>{t("ui.donate.noPerks")}</li>
            <li>{t("ui.donate.notCharity")}</li>
          </ul>
        </section>
      </WebOnly>
      <section aria-labelledby="free-help" className="flex flex-col gap-2">
        <h2 id="free-help" className="font-bold">{t("ui.donate.freeTitle")}</h2>
        <ul className="card divide-y divide-line text-sm">
          <li className="px-4 py-3">{t("ui.donate.free.tell")}</li>
          <li className="px-4 py-3">
            <Link href="/help#send" className="font-semibold text-brand">{t("ui.donate.free.fix")}</Link>
          </li>
          <li className="px-4 py-3">
            <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand">{t("ui.donate.free.discord")}&nbsp;<Icon name="external" /></a>
          </li>
        </ul>
      </section>
      <p className="font-semibold">{t("ui.donate.thanks")}</p>
    </LangProvider>
  );
}

export default function DonatePage() {
  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Suspense fallback={<PageSkeleton />}>
        <Donate />
      </Suspense>
    </section>
  );
}
