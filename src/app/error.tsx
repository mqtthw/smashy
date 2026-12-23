"use client";

// Shown when a page fails to load (for example, the database is unreachable),
// instead of quietly showing an empty page.
import Link from "next/link";
import { useEffect, useEffectEvent, useSyncExternalStore, useTransition } from "react";
import { tryAgain } from "@/lib/errorRetry";
import { useT } from "@/lib/i18n/client";

function watchConnection(changed: () => void) {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
}

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  // Tell the error log (Admin > Health). Server errors are already recorded there; this catches browser ones.
  useEffect(() => {
    const message = error instanceof Error ? error.message : String(error);
    void fetch("/api/errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, digest, path: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  }, [error, digest]);
  // Round 1625: the button shows it's working, says so when the connection is what's missing, and tries by itself
  // when the connection comes back.
  const [trying, startTrying] = useTransition();
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine, () => true);
  const again = () => startTrying(() => tryAgain(error, retry));
  const onBack = useEffectEvent(again);
  useEffect(() => {
    const back = () => onBack();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  return (
    <div role="alert" className="p-4">
      <div className="slab">
        <div className="slab-words">
          <h1 className="text-2xl font-bold">{t("ui.error.title")}</h1>
          <p className="text-muted">{t(online ? "ui.error.body" : "common.offline")}</p>
        </div>
        <span className="damage" aria-hidden="true">999<small>%</small></span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={again} disabled={trying} aria-busy={trying} className="btn btn-md btn-primary">
          {t("ui.error.retry")}
        </button>
        <Link href="/" className="btn btn-md btn-outline">
          {t("ui.error.home")}
        </Link>
      </div>
      {digest && <p className="mt-4 text-meta text-muted">{t("ui.error.code", { code: digest })}</p>}
    </div>
  );
}
