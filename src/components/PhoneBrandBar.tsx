"use client";

// Phones only (round 888): the Smashy wordmark (to the home page) with the same buttons as the home page's
// header (round 902: search, Characters and More; it had only search, so the header changed from page to
// page). Someone opening a shared link to an event or a player page used to see only "← Back" and the tab
// bar. Not on the home page (it has its own header), Reels and an open chat (full screen), or sign-in.
import Icon from "@/components/ui/Icon";
import type { ReactNode } from "react";
import IntentLink from "@/components/ui/IntentLink";
import { usePathname } from "next/navigation";
import Logo from "@/components/Logo";
import RotatingCharacterIcon from "@/components/RotatingCharacterIcon";
import { useT } from "@/lib/i18n/client";

// The home page isn't in SKIP (round 1420): its server copy is built where the path doesn't read "/", so the server
// drew the bar and the browser didn't, a mismatch React fixed by throwing the bar away about 2 s in (the Feed jumped
// up on phones). It's drawn there too now and hidden by globals.css (main:has([data-own-phone-header])).
const SKIP = [/^\/reels/, /^\/messages\/.+/, /^\/signin/, /^\/welcome/, /^\/auth/];

/** The home page header's button look (src/app/page.tsx; the header-btn rule in globals.css). */
export const PHONE_HEADER_BTN = "header-btn";

export default function PhoneBrandBar({ menu, characterIcons }: { menu: ReactNode; characterIcons: string[] }) {
  const pathname = usePathname() ?? "/";
  const t = useT();
  if (SKIP.some((r) => r.test(pathname))) return null;
  return (
    <div className="phone-brand-bar flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 md:hidden print:hidden">
      <IntentLink href="/" aria-label={t("nav.home")}>
        <Logo className="text-2xl" />
      </IntentLink>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
        <IntentLink href="/search" aria-label={t("feed.search")} title={t("feed.search")} className={PHONE_HEADER_BTN}>
          <Icon name="search" className="h-5 w-5" />
        </IntentLink>
        <IntentLink href="/games" title={t("feed.resources")} className={PHONE_HEADER_BTN}>
          <RotatingCharacterIcon icons={characterIcons} />
          {/* The smallest phones (under 360px): the face alone, or the bar is wider than the screen (round 1625). */}
          <span className="max-[359px]:sr-only">{t("feed.resources")}</span>
        </IntentLink>
        {menu}
      </div>
    </div>
  );
}
