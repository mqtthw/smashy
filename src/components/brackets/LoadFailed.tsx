"use client";
// start.gg (or parry.gg) didn't answer: what happened, and "Try again" that asks once more without leaving the page
// (round 1625). `auto`: how many times it also asks by itself, half a minute apart, so a bracket someone is following
// comes back after a busy minute. The words come from the page, which has the visitor's language already.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

export default function LoadFailed({ text, again, auto = 0, className = "" }: { text: string; again: string; auto?: number; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tries, setTries] = useState(0);
  const last = useRef(0); // when it was last asked for
  useEffect(() => {
    if (tries >= auto) return;
    if (!last.current) last.current = Date.now(); // the page itself has just asked
    const ask = () => {
      // Hidden or offline, nothing is asked for, so it doesn't use up a try: coming back does it.
      if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last.current < 29_500) return;
      last.current = Date.now();
      setTries((n) => n + 1);
      start(() => router.refresh());
    };
    const timer = setInterval(ask, 30_000);
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("online", ask);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener("online", ask);
    };
  }, [tries, auto, router]);
  const byHand = () => {
    if (pending) return;
    last.current = Date.now();
    start(() => router.refresh());
  };
  return (
    <div className={`card flex flex-col items-start gap-3 p-4 ${className}`}>
      <p role="status" className="text-sm text-muted">{text}</p>
      <button type="button" aria-disabled={pending} aria-busy={pending} onClick={byHand} className="btn btn-md btn-outline">
        {again}
      </button>
    </div>
  );
}
