"use client";

import Icon from "@/components/ui/Icon";
import { useRouter, useSearchParams } from "next/navigation";
import { urlGame } from "./FeedPanes";
import { newestHref } from "./newestHref";
import { useEffect, useState, useTransition } from "react";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { useT } from "@/lib/i18n/client";

/**
 * "3 new posts" at the top of the feed: checks every minute (while the tab is open) for posts made
 * since the page loaded. Tapping it reloads the feed and scrolls to the top (guests go to the newest posts).
 */
export default function NewPostsBanner({ since, game, following = false, viewerId = null }: { since: string; game?: string; following?: boolean; viewerId?: string | null }) {
  const router = useRouter();
  const t = useT();
  const [count, setCount] = useState(0);
  const [from, setFrom] = useState(since);
  const [newest, setNewest] = useState<string | null>(null); // guests: when the newest post was made
  const [loading, startLoading] = useTransition(); // the button stays, busy, until the new posts are here
  // Game tabs switch without a server trip (round 559): read the tab from the address (round 630).
  const tab = urlGame(useSearchParams());
  const shown = tab ? (tab === "all" ? undefined : tab) : game;

  useEffect(() => {
    let alive = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      // Guests (round 748): a small shared answer instead of downloading the database library to count
      // rows; it lists when the newest public posts were made (up to 20).
      if (!viewerId && !following) {
        const res = await fetch(`/api/feed/latest${shown ? `?game=${encodeURIComponent(shown)}` : ""}`).catch(() => null);
        if (!res?.ok || !alive) return;
        const { at } = (await res.json().catch(() => ({ at: [] }))) as { at?: string[] };
        if (!alive) return;
        setCount((at ?? []).filter((time) => Date.parse(time) > Date.parse(from)).length);
        setNewest(at?.[0] ?? null); // newest first
        return;
      }
      // Members: the first check is a minute after the page loads; the library downloads then.
      const supabase = await loadBrowserClient().catch(() => null);
      if (!supabase || !alive) return;
      // Count only what this feed would show: new top-level posts (not clip/set/ruleset talk), in this
      // game tab and view, not your own.
      let q = supabase
        .from(following ? "following_feed_items" : "feed_items")
        .select("post_id", { count: "exact", head: true })
        .eq("kind", "post")
        .is("ruleset_id", null)
        .is("set_ref_id", null)
        .is("reel_clip_id", null)
        .gt("at", from);
      if (shown) q = q.eq("game", shown);
      if (viewerId) q = q.neq("actor_id", viewerId);
      const { count: n } = await q;
      if (alive) setCount(n ?? 0);
    };
    const t = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, [from, shown, following, viewerId]);

  // Always there, empty until there's news: screen readers only announce what changes inside a live region.
  if (!count) return <div role="status" />;
  return (
    <div role="status" className="rise sticky top-[calc(3rem+env(safe-area-inset-top,0px))] z-10 flex justify-center py-1">
      <button
        type="button"
        disabled={loading}
        aria-busy={loading}
        onClick={() => {
          // A guest's first page is a kept copy: reading it again showed the same posts, and the button was gone.
          if (!viewerId && !following) return startLoading(() => router.push(newestHref(shown, newest, Date.now())));
          const asked = new Date().toISOString();
          window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          startLoading(() => {
            router.refresh();
            setCount(0);
            setFrom(asked);
          });
        }}
        className="btn btn-sm btn-primary shadow"
      >
        <Icon name="arrowUp" /> {t("feed.newPosts", { n: count })}
      </button>
    </div>
  );
}
