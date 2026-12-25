"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { liveRefresh } from "@/lib/liveRefresh";
import { subscribeAsUser } from "@/lib/supabase/realtime";

// Not a ref: going back can show the inbox from the browser's saved copy of the page, with a new InboxLive in it.
let left = false;

/**
 * Refreshes the inbox when a message arrives in any of your chats. A busy group chat can send many
 * messages a minute: they become one refresh, at most every 3 seconds, and none while the tab is in
 * the background (it catches up when you come back). Also once each time you return to the inbox: it is
 * shown as you left it, so a chat you just read or answered would still look unread.
 */
export default function InboxLive() {
  const router = useRouter();
  useEffect(() => {
    if (left) router.refresh();
    left = false;
    const live = liveRefresh({ refresh: () => router.refresh(), settleMs: 400, jitterMs: 0, minGapMs: 3_000 });
    const stop = subscribeAsUser(
      (client) => client.channel(`inbox-${Math.random().toString(36).slice(2)}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, live.onChange),
      { onStatus: live.onStatus },
    );
    document.addEventListener("visibilitychange", live.onVisible);
    return () => {
      left = true;
      live.stop();
      document.removeEventListener("visibilitychange", live.onVisible);
      stop();
    };
  }, [router]);
  return null;
}
