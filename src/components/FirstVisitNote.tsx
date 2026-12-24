"use client";
// On a visitor's first page, note where they came from in one small cookie (round 1602, signupSource.ts),
// read only if they create an account. And when another site or a shared link brought this tab here, add one to
// that day's total (round 1639, link_visits): the source and the area of the site, nothing about the visitor.
import { useEffect } from "react";
import { SOURCE_COOKIE, SOURCE_MAX_AGE, encodeSource, linkVisit, sourceFromVisit } from "@/lib/signupSource";

const COUNTED_KEY = "smashy-visit-counted";

export default function FirstVisitNote() {
  useEffect(() => {
    try {
      const platform = (window as Window & { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() ?? null;
      const from = sourceFromVisit({ referrer: document.referrer, search: location.search, pathname: location.pathname, host: location.hostname, app: platform });

      // Only a tab's first page counts, so a reload, or coming back from signing in with Google, isn't another visit.
      if (!sessionStorage.getItem(COUNTED_KEY)) {
        sessionStorage.setItem(COUNTED_KEY, "1");
        const visit = navigator.webdriver ? null : linkVisit(from, location.pathname);
        // A plain request instead of the database client, which most pages don't otherwise load.
        if (visit) {
          void fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/count_link_visit`, {
            method: "POST",
            keepalive: true,
            headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, "Content-Type": "application/json" },
            body: JSON.stringify({ p_source: visit.source, p_area: visit.area }),
          }).catch(() => {});
        }
      }

      if (document.cookie.split("; ").some((c) => c.startsWith(`${SOURCE_COOKIE}=`))) return;
      document.cookie = `${SOURCE_COOKIE}=${encodeSource(from)}; path=/; max-age=${SOURCE_MAX_AGE}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    } catch {}
  }, []);
  return null;
}
