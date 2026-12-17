"use client";

import { SpeedInsights } from "@vercel/speed-insights/next";
import { countThisBrowser, keepSpeedEvent } from "@/lib/speedEvents";

const counted = () => (typeof navigator === "undefined" ? true : countThisBrowser(navigator.userAgent, navigator.webdriver === true));

/** Vercel Speed Insights, minus the pages and the scraper whose measurements aren't worth their share of the monthly allowance (see speedEvents.ts). */
export default function SpeedInsightsFiltered() {
  return <SpeedInsights beforeSend={(event) => (counted() && keepSpeedEvent(event.url) ? event : null)} />;
}

// Vercel Web Analytics (AnalyticsFiltered, rounds 520-1117) was removed in round 1237: it is switched off in Vercel.
// keepAnalyticsEvent in speedEvents.ts stays, for if it comes back.
