import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import JoinDialogMount from "@/components/accounts/JoinDialogMount";
import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, Geist_Mono } from "next/font/google";
import AppNav from "@/components/AppNav";
import SideAccounts from "@/components/accounts/SideAccounts";
import { PageCounter } from "@/components/ui/BackLink";
import { Suspense } from "react";
import SideColumn from "@/components/SideColumn";
import PhoneBrandBar, { PHONE_HEADER_BTN } from "@/components/PhoneBrandBar";
import MoreMenu from "@/components/feed/MoreMenu";
import ScrollMemory from "@/components/ScrollMemory";
import { STOCK_ICON_KEYS } from "@/lib/stockIconKeys";

/** Every fourth Melee and Ultimate stock icon, for the phone bar's Characters button (as on the home page). */
const HEADER_CHARACTER_ICONS = (["melee", "ultimate"] as const).flatMap((g) =>
  [...(STOCK_ICON_KEYS[g] ?? [])].filter((_, i) => i % 4 === 0).map((k) => `/stock/${g}/${k}.webp`),
);
import StreamDock from "@/components/majors/StreamDock";
import Toaster from "@/components/ui/Toaster";
import InstallPrompt from "@/components/InstallPrompt";
import RateAppPrompt from "@/components/RateAppPrompt";
import NativeAppBridge from "@/components/NativeAppBridge";
import ScrollIndicator from "@/components/ScrollIndicator";
import ServiceWorker from "@/components/push/ServiceWorker";
import SpeedInsightsFiltered, { AnalyticsFiltered } from "@/components/SpeedInsightsFiltered";
import { siteUrl } from "@/lib/siteMeta";
import { T } from "@/lib/i18n/client";
import "./globals.css";

// Text (round 1133, Matthew chose it from six on 2026-12-02: "I like Barlow Condensed + Barlow"): Barlow, a sporty
// grotesque, with Barlow Condensed for titles and the menu skin's slanted headings, the tournament-broadcast look.
// Neither is a variable font, so the weights the site uses are listed (and italics, which the menu skin slants).
const bodyFont = Barlow({
  variable: "--font-body-face",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800", "900"],
  style: ["normal", "italic"],
});
const displayFont = Barlow_Condensed({
  variable: "--font-display-face",
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800", "900"],
  style: ["normal", "italic"],
  preload: false, // only titles use it; the text face loads first
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});


export const metadata: Metadata = {
  // The home page's title says what the site is (round 784): "Smashy" alone matched no search but its own name.
  title: { default: "Smashy: Smash Bros. tournaments, brackets, history and guides", template: "%s · Smashy" },
  applicationName: "Smashy",
  appleWebApp: { capable: true, title: "Smashy", statusBarStyle: "default" },
  description: "Everything Smash: locals and brackets, clips, results, and guides to get new players started.",
  // Link previews (iMessage, Discord, X…) need full addresses for their images.
  metadataBase: siteUrl(),
  // No title or description here on purpose: a link preview then uses each page's own (a ruleset's
  // name, a character page's title). Set here, they replaced those on every page without its own.
  openGraph: { siteName: "Smashy", type: "website" },
  twitter: { card: "summary_large_image" },
  // Proves to Google Search Console that this site is ours (public by design, not a secret).
  // Two tags: the first was made for the old address (smashy-five.vercel.app); the second is the one
  // Search Console gave for https://smashy.gg itself when that was added (2026-11-23).
  verification: { google: ["auy3mk9y4XDgBXNbABT4qZDl-Zqae24VI6vWBD4z6zQ", "TXW5OkqJ1HFqq92Gg8U8Pbb6re2Ao9is36Ml2UHUuLo"] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // installed app: draw under the phone's notch/home bar (the nav pads for it)
  // Browser/phone bar color follows the theme.
  themeColor: "#0d0b2a", // the menu skin's indigo, day and night (round 912)
};

// Applies a saved Light/Dark choice before the page paints, so it never flashes the wrong theme.
// Its first line turns on the menu skin preview (round 908): the menu skin is the default since round 912
// (data-skin on <html> below); ?skin=off shows the old look in that browser, ?skin=on brings the skin back.
const themeScript = `try{var q=new URLSearchParams(location.search).get("skin");if(q==="off")localStorage.setItem("smashy-skin","off");else if(q)localStorage.removeItem("smashy-skin");if(localStorage.getItem("smashy-skin")==="off")document.documentElement.removeAttribute("data-skin")}catch(e){}
try{var t=localStorage.getItem("smashy-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);if(localStorage.getItem("smashy-hide-mains")==="1")document.documentElement.setAttribute("data-hide-mains","");if(localStorage.getItem("smashy-spoiler-mode")==="1")document.documentElement.setAttribute("data-spoiler-mode","")}catch(e){}
try{var m=document.cookie.match(/(?:^|; )lang=(en|es|ja|fr)(?:;|$)/),l=m?m[1]:"en";if(!m){var ls=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||"en"];for(var i=0;i<ls.length;i++){var c=String(ls[i]).slice(0,2).toLowerCase();if(c==="en"||c==="es"||c==="ja"||c==="fr"){l=c;break}}document.cookie="lang="+l+"; path=/; max-age=31536000; samesite=lax"}document.documentElement.lang=l}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-skin="melee" className={`${bodyFont.variable} ${displayFont.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Profile pictures, post photos and videos come from Supabase's address: connect to it while the
            page is still arriving, not when the first picture shows up (round 567, about 0.1-0.3 s on
            phones). Two connections: pictures load without credentials, the live updates with them. */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL && (
          <>
            <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />
            <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="anonymous" />
          </>
        )}
      </head>
      <body className="min-h-full md:flex md:justify-center">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-foreground focus:px-4 focus:py-2 focus:font-bold focus:text-background"
        >
          <T k="nav.skip" />
        </a>
        <AppNav accounts={<Suspense fallback={null}><SideAccounts /></Suspense>} />
        <Suspense fallback={null}>
          <PageCounter />
        </Suspense>
        {/* The bottom padding leaves room for the floating tab bar on phones */}
        <main id="main" tabIndex={-1} className="min-h-screen outline-none w-full min-w-0 max-w-2xl pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:border-r md:border-line md:pb-0">
          {/* Phones: the wordmark and search on inner pages (round 888). Suspense: it reads the path. */}
          <Suspense fallback={null}>
            <PhoneBrandBar
              characterIcons={HEADER_CHARACTER_ICONS}
              // The menu's links only: its profile and admin parts read the database, and this is on every page.
              menu={<MoreMenu className={PHONE_HEADER_BTN} />}
            />
          </Suspense>
          {children}
        </main>
        {/* Wide screens: Live now, coming up and majors on the right (round 500). */}
        {/* In Suspense: SideColumn reads the page's path (layout hooks need it, round 681). */}
        <Suspense fallback={null}>
          <SideColumn />
        </Suspense>
        {/* The live stream that keeps playing while you move between pages (round 718). */}
        <StreamDock />
        <Toaster />
        {/* It reads the page address (usePathname), which can't be prerendered outside Suspense. */}
        <Suspense fallback={null}>
          <InstallPrompt />
        </Suspense>
        <Suspense fallback={null}>
          <RateAppPrompt />
        </Suspense>
        <NativeAppBridge />
        <ScrollIndicator />
        {/* The Feed, Arcade, Events and Play keep their place when you come back (round 1018). It reads the path. */}
        <Suspense fallback={null}>
          <ScrollMemory />
        </Suspense>
        <ServiceWorker />
        <KeyboardShortcuts />
        {/* "Join Smashy" links open a small window instead of the sign-in page (round 1107). */}
        <Suspense fallback={null}>
          <JoinDialogMount />
        </Suspense>
        {/* Visit counts (Vercel Web Analytics, round 520): no cookies, no ads; see /privacy. The scraper's
            visits aren't counted (round 823). */}
        <AnalyticsFiltered />
        {/* Real visitors' page speed (Vercel Speed Insights, round 523). Player pages aren't measured (round 804). */}
        <SpeedInsightsFiltered />
      </body>
    </html>
  );
}
