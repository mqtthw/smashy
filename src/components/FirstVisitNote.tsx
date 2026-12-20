"use client";
// On a visitor's first page, note where they came from in one small cookie (round 1602, signupSource.ts).
// It is read only if they create an account. Nothing is sent anywhere from here, and it's written once.
import { useEffect } from "react";
import { SOURCE_COOKIE, SOURCE_MAX_AGE, encodeSource, sourceFromVisit } from "@/lib/signupSource";

export default function FirstVisitNote() {
  useEffect(() => {
    try {
      if (document.cookie.split("; ").some((c) => c.startsWith(`${SOURCE_COOKIE}=`))) return;
      const platform = (window as Window & { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() ?? null;
      const from = sourceFromVisit({ referrer: document.referrer, search: location.search, pathname: location.pathname, host: location.hostname, app: platform });
      document.cookie = `${SOURCE_COOKIE}=${encodeSource(from)}; path=/; max-age=${SOURCE_MAX_AGE}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    } catch {}
  }, []);
  return null;
}
