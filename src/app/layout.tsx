import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import PadNav from "@/components/pad/PadNav";
import JoinDialogMount from "@/components/accounts/JoinDialogMount";
import type { Metadata, Viewport } from "next";
import { Geist_Mono, Instrument_Sans, Tomorrow } from "next/font/google";
import AppNav from "@/components/AppNav";
import Room from "@/components/Room";
import { ROOM_SCRIPT } from "@/lib/room";
import { SEASON_SCRIPT } from "@/lib/season";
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
import FirstVisitNote from "@/components/FirstVisitNote";
import RateAppPrompt from "@/components/RateAppPrompt";
import NativeAppBridge from "@/components/NativeAppBridge";
import ScrollIndicator from "@/components/ScrollIndicator";
import ServiceWorker from "@/components/push/ServiceWorker";
import SpeedInsightsFiltered from "@/components/SpeedInsightsFiltered";
import { siteUrl } from "@/lib/siteMeta";
import { T } from "@/lib/i18n/client";
import PageMotion from "@/components/PageMotion";
import "./globals.css";
import "./motion.css";
// The visual overhaul, one file per area (docs/visual-overhaul.md); after globals.css so they win.
import "./look/background.css";
import "./look/season.css";
import "./look/type.css";
import "./look/surfaces.css";
import "./look/nav.css";
import "./look/home.css";
import "./look/events.css";
import "./look/stats.css";
import "./look/learn.css";
import "./look/frames.css";
import "./look/social.css";
import "./look/arcade.css";
import "./look/icons.css";
import "./look/pages.css";

// Text: Instrument Sans; titles, buttons and labels: Tomorrow, whose letters have the same clipped corners as the
// panels (the visual overhaul, 2026-12-23; the pair was picked from twelve on real pages). Before: Barlow (round 1133)
// and Chakra Petch (round 1554), Barlow Condensed before that. The sizes and rules are in look/type.css.
//
// What a page downloads first: only the plain alphabet of the text face (one variable file, about 30 KB, holds every
// weight) and the slanted title face (two files of 8 KB). Preloading everything once made each visit fetch 24 files,
// about 400 KB, ahead of the page itself (round 1237), and preloading nothing made the first words late on a slow
// phone (round 1491). `subsets` only says what is preloaded: accented letters (latin-ext) still load when a page uses
// them, and so do the slanted text face and the upright title face below.
const bodyFont = Instrument_Sans({ variable: "--font-body-face", subsets: ["latin"], style: "normal" });
const displayFont = Tomorrow({ variable: "--font-display-face", subsets: ["latin"], weight: ["600", "700"], style: "italic" });
// More faces of the same two families, fetched only by a page that uses them; nothing uses these objects directly.
const bodyItalic = Instrument_Sans({ subsets: ["latin"], style: "italic", preload: false });
const displayUpright = Tomorrow({ subsets: ["latin"], weight: ["600", "700"], style: "normal", preload: false });
void bodyItalic;
void displayUpright;

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false, // code text only; it was the first file every visit downloaded (round 1491)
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
  themeColor: "#0b0d20", // the menu skin's page color (--plane-0), day and night
};

// Applies a saved Light/Dark choice before the page paints, so it never flashes the wrong theme.
// The menu skin is the one look (data-skin on <html> below); its ?skin=off switch went in round 1307.
const themeScript = `try{var t=localStorage.getItem("smashy-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);if(localStorage.getItem("smashy-hide-mains")==="1")document.documentElement.setAttribute("data-hide-mains","");if(localStorage.getItem("smashy-spoiler-mode")==="1")document.documentElement.setAttribute("data-spoiler-mode","")}catch(e){}
${ROOM_SCRIPT}
${SEASON_SCRIPT}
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
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[4px] focus:bg-foreground focus:px-4 focus:py-2 focus:font-bold focus:text-background"
        >
          <T k="nav.skip" />
        </a>
        {/* The grid and the turning shape behind every page (look/background.css). */}
        <Room />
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
        {/* Where a new visitor came from, noted once on their device (round 1602). */}
        <FirstVisitNote />
        <ScrollIndicator />
        {/* The Feed, Arcade, Events and Play keep their place when you come back (round 1018). It reads the path. */}
        <Suspense fallback={null}>
          <ScrollMemory />
        </Suspense>
        {/* A soft fade between pages, and a thin bar while a slow one loads (round 1625). */}
        <Suspense fallback={null}>
          <PageMotion />
        </Suspense>
        <ServiceWorker />
        <KeyboardShortcuts />
        {/* A controller moves around every page (round 1395). */}
        <Suspense fallback={null}>
          <PadNav />
        </Suspense>
        {/* "Join Smashy" links open a small window instead of the sign-in page (round 1107). */}
        <Suspense fallback={null}>
          <JoinDialogMount />
        </Suspense>
        {/* Vercel Web Analytics (round 520) was switched off in Vercel on 2026-12-05 to save money, so its
            script is gone too (round 1237): one less download and request on every page. */}
        {/* Real visitors' page speed (Vercel Speed Insights, round 523). Player pages aren't measured (round 804). */}
        <SpeedInsightsFiltered />
      </body>
    </html>
  );
}
