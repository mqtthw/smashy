"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { countThisBrowser, keepAnalyticsEvent, keepSpeedEvent } from "@/lib/speedEvents";

const counted = () => (typeof navigator === "undefined" ? true : countThisBrowser(navigator.userAgent, navigator.webdriver === true));

/** Vercel Speed Insights, minus the pages and the scraper whose measurements aren't worth their share of the monthly allowance (see speedEvents.ts). */
export default function SpeedInsightsFiltered() {
  return <SpeedInsights beforeSend={(event) => (counted() && keepSpeedEvent(event.url) ? event : null)} />;
}

/** Vercel Web Analytics (visit counts), minus scrapers' visits and set and player pages (rounds 823, 1117; see speedEvents.ts). */
export function AnalyticsFiltered() {
  return <Analytics beforeSend={(event) => (counted() && keepAnalyticsEvent(event.url) ? event : null)} />;
}
