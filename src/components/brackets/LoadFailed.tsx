"use client";
// start.gg (or parry.gg) didn't answer: what happened, and "Try again" that asks once more without leaving the page
// (round 1625). `auto`: how many times it also asks by itself, half a minute apart, so a bracket someone is following
// comes back after a busy minute. The words come from the page, which has the visitor's language already.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

export default function LoadFailed({ text, again, auto = 0, className = "" }: { text: string; again: string; auto?: number; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries >= auto) return;
    const timer = setTimeout(() => {
      setTries(tries + 1);
      if (document.visibilityState === "visible" && navigator.onLine) start(() => router.refresh());
    }, 30_000);
    return () => clearTimeout(timer);
  }, [tries, auto, router]);
  return (
    <div className={`card flex flex-col items-start gap-3 p-4 ${className}`}>
      <p role="status" className="text-sm text-muted">{text}</p>
      <button type="button" aria-disabled={pending} aria-busy={pending} onClick={() => !pending && start(() => router.refresh())} className="btn btn-md btn-outline">
        {again}
      </button>
    </div>
  );
}
