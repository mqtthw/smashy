// FAQ (round 1540, Matthew: "We should have an faq & donate page"): short answers to what players ask,
// each behind its question (a <details>, so nothing to load). Every answer says what the site does
// today; check the feature before changing one. Public, no data, in all four languages.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import GetTheApp from "@/components/GetTheApp";
import WebOnly from "@/components/WebOnly";
import { LangProvider } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";
import { CONTACT_EMAIL, DISCORD_INVITE } from "@/lib/contact";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { pageMeta } from "@/lib/siteMeta";

export const metadata = pageMeta(
  "FAQ",
  "Answers to common questions about Smashy: is it free, signing in, linking start.gg, which games, where results come from, privacy, the apps and how to reach us.",
);

type T = Awaited<ReturnType<typeof getT>>;
/** One question. `extra` goes under the answer (a link or two); `webOnly` hides it inside the store apps. */
type Item = { key: string; extra?: (t: T) => ReactNode; vars?: (t: T) => Record<string, string>; webOnly?: boolean };

const go = "text-sm font-semibold text-brand";
const ITEMS: Item[] = [
  { key: "what", extra: (t) => <Link href="/about" className={go}>{t("ui.more.about")}</Link> },
  { key: "free" },
  { key: "account", extra: (t) => <Link prefetch={false} href="/signin" className={go}>{t("ui.about.join")}</Link> },
  { key: "signin" },
  { key: "startgg", extra: (t) => <Link href="/profile" className={go}>{t("ui.faq.go.profile")}</Link> },
  { key: "games", extra: (t) => <Link href="/games" className={go}>{t("ui.faq.go.games")}</Link> },
  { key: "results", extra: (t) => <Link href="/help?kind=history#send" className={go}>{t("ui.more.help")}</Link> },
  { key: "privacy", vars: (t) => ({ stats: t("people.showStats.title"), hide: t("people.player.askHide") }), extra: (t) => <Link href="/privacy" className={go}>{t("ui.about.privacy")}</Link> },
  { key: "apps", extra: () => <GetTheApp /> },
  { key: "host", extra: (t) => <Link href="/host/about" className={go}>{t("ui.about.hostingFor")}</Link> },
  {
    key: "contact",
    extra: (t) => (
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        <Link href="/help#send" className={go}>{t("ui.more.help")}</Link>
        <a href={`mailto:${CONTACT_EMAIL}`} className={go}>{CONTACT_EMAIL}</a>
      </span>
    ),
  },
  { key: "discord", extra: (t) => <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" className={go}>{t("ui.about.discordJoin")}&nbsp;<Icon name="external" /></a> },
  { key: "donate", webOnly: true, extra: (t) => <Link href="/donate" className={go}>{t("ui.faq.go.donate")}</Link> },
];

async function Faq() {
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <LangProvider lang={lang}>
      <PageHeader title={t("ui.faq.title")} hint={t("ui.faq.intro")} />
      <ul className="card divide-y divide-line">
        {ITEMS.map((item) => {
          const row = (
            <li key={item.key}>
              <details className="faq group">
                <summary className="flex cursor-pointer list-none items-center gap-3 font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{t(`ui.faq.${item.key}.q` as MessageKey)}</span>
                  <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-45"><Icon name="plus" /></span>
                </summary>
                <div className="faq-answer">
                  <p>{t(`ui.faq.${item.key}.a` as MessageKey, item.vars?.(t))}</p>
                  {item.extra?.(t)}
                </div>
              </details>
            </li>
          );
          return item.webOnly ? <WebOnly key={item.key}>{row}</WebOnly> : row;
        })}
      </ul>
    </LangProvider>
  );
}

export default function FaqPage() {
  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Suspense fallback={<PageSkeleton />}>
        <Faq />
      </Suspense>
    </section>
  );
}
