import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import PadNav from "@/components/pad/PadNav";
import JoinDialogMount from "@/components/accounts/JoinDialogMount";
import type { Metadata, Viewport } from "next";
import { Barlow, Chakra_Petch, Geist_Mono } from "next/font/google";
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
import FirstVisitNote from "@/components/FirstVisitNote";
import RateAppPrompt from "@/components/RateAppPrompt";
import NativeAppBridge from "@/components/NativeAppBridge";
import ScrollIndicator from "@/components/ScrollIndicator";
import ServiceWorker from "@/components/push/ServiceWorker";
import SpeedInsightsFiltered from "@/components/SpeedInsightsFiltered";
import { siteUrl } from "@/lib/siteMeta";
import { T } from "@/lib/i18n/client";
import "./globals.css";

// Text: Barlow, a sporty grotesque (round 1133, Matthew chose it on 2026-12-02). Titles, buttons and the menu skin's
// slanted headings: Chakra Petch (round 1554; Matthew, 2026-12-15, found the heavy Barlow titles ugly and picked it
// from five shown on real pages: squared-off and lighter, closer to a game menu). Titles were Barlow Condensed and
// Barlow 900 italic before. Neither is a variable font, so the weights the site uses are listed (and italics).
const bodyFont = Barlow({
  variable: "--font-body-face",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800", "900"],
  style: ["normal", "italic"],
  // Round 1237: not preloaded. Preloading made every visit fetch all 24 files (6 weights, italics, two alphabets),
  // about 400 KB ahead of the page itself on a phone; now the browser fetches only the few the page uses.
  preload: false,
});
const displayFont = Chakra_Petch({
  variable: "--font-display-face",
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700"], // 700 is its heaviest
  style: ["normal", "italic"],
  preload: false, // only titles use it; the text face loads first
});

// Round 1491: the two faces the Feed's first screen leans on (plain text, and the slanted heavy headings such as
// "New to Smash?", its largest text) are preloaded on their own, so a phone starts them with the page instead of
// after the stylesheet (they were arriving at about 3 s on a slow phone). Same family and files as bodyFont above,
// so the browser reuses these downloads; nothing uses these two objects directly.
const preloadBodyText = Barlow({ weight: "400", style: "normal", subsets: ["latin"], preload: true });
const preloadHeadings = Chakra_Petch({ weight: "700", style: "italic", subsets: ["latin"], preload: true }); // was Barlow 900 italic
void preloadBodyText;
void preloadHeadings;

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
  themeColor: "#0d0b2a", // the menu skin's indigo, day and night (round 912)
};

// Applies a saved Light/Dark choice before the page paints, so it never flashes the wrong theme.
// The menu skin is the one look (data-skin on <html> below); its ?skin=off switch went in round 1307.
const themeScript = `try{var t=localStorage.getItem("smashy-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);if(localStorage.getItem("smashy-hide-mains")==="1")document.documentElement.setAttribute("data-hide-mains","");if(localStorage.getItem("smashy-spoiler-mode")==="1")document.documentElement.setAttribute("data-spoiler-mode","")}catch(e){}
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
        {/* Where a new visitor came from, noted once on their device (round 1602). */}
        <FirstVisitNote />
        <ScrollIndicator />
        {/* The Feed, Arcade, Events and Play keep their place when you come back (round 1018). It reads the path. */}
        <Suspense fallback={null}>
          <ScrollMemory />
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
