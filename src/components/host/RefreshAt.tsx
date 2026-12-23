"use client";

// Reloads the page's data once at a set moment (round 1625): a player waiting for check-in to open used to watch the
// countdown end and no button appear. A few seconds' spread, so a full event doesn't reload all at once.
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function RefreshAt({ iso }: { iso: string }) {
  const router = useRouter();
  useEffect(() => {
    const wait = Date.parse(iso) - Date.now();
    if (wait <= 0 || wait > 12 * 3_600_000) return;
    const id = setTimeout(() => router.refresh(), wait + 1_000 + Math.random() * 4_000);
    return () => clearTimeout(id);
  }, [iso, router]);
  return null;
}
