import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Page not found" };

/** Where a visitor with a broken link most likely wanted to go (round 806): the guest home page's main places. */
const PLACES = [
  { href: "/events", k: "ui.guest.t.events" },
  { href: "/search?tab=players", k: "ui.guest.t.players" },
  { href: "/history", k: "ui.guest.t.history" },
  { href: "/games", k: "ui.guest.t.characters" },
] as const;

/**
 * Round 907 (checklist.design's 404 list): a search box, for when the visitor knows what they were after, and a
 * way to tell Smashy about the broken link, after the way home, with the main places.
 */
async function NotFoundBody() {
  const t = await getT();
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="slab">
        <div className="slab-words">
          <h1 className="text-2xl font-bold">{t("ui.notFound.title")}</h1>
          <p className="text-muted">{t("ui.notFound.body")}</p>
          <Link href="/" className="btn btn-md btn-primary">{t("ui.error.home")}</Link>
        </div>
        <span className="damage" aria-hidden="true">404<small>%</small></span>
      </div>
      <form action="/search" method="get" role="search" className="flex gap-2">
        <input type="search" name="q" aria-label={t("feed.search")} placeholder={t("ui.notFound.searchPlaceholder")} className="field min-w-0 flex-1" />
        <button type="submit" className="btn btn-md btn-outline">{t("feed.search")}</button>
      </form>
      <nav className="flex flex-wrap gap-2">
        {PLACES.map((p) => (
          <Link key={p.href} href={p.href} className="chip">{t(p.k)}</Link>
        ))}
      </nav>
      <p className="text-sm text-muted">
        <Link href="/help?kind=feedback#send" className="link inline-block py-1">{t("ui.notFound.report")}</Link>
      </p>
    </div>
  );
}

/** In Suspense: the words follow the visitor's language, read from a cookie. */
export default function NotFound() {
  return (
    <Suspense fallback={<div className="px-4 py-16" />}>
      <NotFoundBody />
    </Suspense>
  );
}
