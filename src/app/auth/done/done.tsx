"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { SIGNIN_CHANNEL, type SignInTabMessage } from "@/lib/signinTab";

/** How long the tab that started sign-in gets to answer before this one carries on by itself. */
const ANSWER_WAIT_MS = 1500;

/**
 * Tells the tab that opened this one that sign-in is done. If it answers, this tab closes itself (and
 * says it can be closed, where the browser won't let a page close its own tab). If nothing answers (that
 * tab was closed), this tab becomes the Smashy tab: on to /welcome, as sign-in always did.
 */
export default function SignInDone({ needsSetup }: { needsSetup: boolean }) {
  const t = useT();
  const [answered, setAnswered] = useState(false);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      window.location.replace("/welcome");
      return;
    }
    let heard = false;
    const channel = new BroadcastChannel(SIGNIN_CHANNEL);
    channel.onmessage = (e: MessageEvent<SignInTabMessage>) => {
      if (e.data?.type !== "ack" || heard) return;
      heard = true;
      window.close();
      setAnswered(true);
    };
    channel.postMessage({ type: "done", needsSetup } satisfies SignInTabMessage);
    const timer = window.setTimeout(() => {
      if (!heard) window.location.replace("/welcome");
    }, ANSWER_WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      channel.close();
    };
  }, [needsSetup]);

  if (!answered) return <p role="status" className="text-muted">{t("signin.tab.working")}</p>;
  return (
    <>
      <h1 className="text-2xl font-bold">{t("signin.tab.done")}</h1>
      <p className="text-muted">{t("signin.tab.close")}</p>
      {/* A plain link, so it's a full page load with the new login. */}
      <a href="/welcome" className="btn btn-md btn-outline self-start">{t("signin.tab.stay")}</a>
    </>
  );
}
