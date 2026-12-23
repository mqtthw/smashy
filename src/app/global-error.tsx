"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DEFAULT_LANG, isLang, LANG_COOKIE, pickLang, type Lang, type MessageKey } from "@/lib/i18n/base";
import { tryAgain } from "@/lib/errorRetry";
import { loadLang, translateNow } from "@/lib/i18n/client";

// No providers or layout script here, so the language comes straight from the saved choice (the
// cookie), else the browser's languages. English on the server.
const noop = () => () => {};
function readLang(): Lang {
  const saved = document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`))?.[1];
  return isLang(saved) ? saved : pickLang(navigator.languages ?? navigator.language);
}

// Last-resort error screen if the whole app shell fails. It can't use the site's
// stylesheet, so it carries its own minimal styles and is dark like the rest.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const lang = useSyncExternalStore(noop, readLang, () => DEFAULT_LANG);
  // English until the visitor's language has been fetched, then again in theirs.
  const [, setReady] = useState(false);
  useEffect(() => void loadLang(lang).then(() => setReady(true)), [lang]);
  const t = (key: MessageKey) => translateNow(lang, key);
  // Tell the error log (Admin > Health): the worst failures used to be the only ones never recorded.
  useEffect(() => {
    const message = error instanceof Error ? error.message : String(error);
    const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
    void fetch("/api/errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: `(whole app) ${message}`, digest, path: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  }, [error]);
  return (
    <html lang={lang}>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          alignItems: "center",
          boxSizing: "border-box",
          fontFamily: "system-ui, sans-serif",
          colorScheme: "dark",
          color: "#f5f6ff",
          // The page, with one plane cut at 12 degrees (docs/visual-overhaul.md).
          background: "linear-gradient(102deg, #0b0d20 72%, #3b3fa8 calc(72% + 1px))",
          padding: "24px 34% 24px max(24px, calc(50vw - 480px))",
        }}
      >
        <title>Smashy: something went wrong</title>
        <div>
          <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.15 }}>{t("ui.error.title")}</h1>
          <p style={{ color: "#aeb4d6", lineHeight: 1.5 }}>{t("ui.error.appBody")}</p>
          <button
            type="button"
            onClick={() => tryAgain(error, retry)}
            style={{ marginTop: 8, minHeight: 44, padding: "8px 20px", borderRadius: 3, border: 0, background: "#d8281c", color: "#fff", font: "inherit", fontWeight: 700, cursor: "pointer" }}
          >
            {t("ui.error.retry")}
          </button>
          {/* A plain link: a full load of the home page, since the app itself is what broke (round 1625). */}
          <p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ display: "inline-block", padding: 12, color: "inherit" }}>{t("ui.error.home")}</a>
          </p>
        </div>
      </body>
    </html>
  );
}
