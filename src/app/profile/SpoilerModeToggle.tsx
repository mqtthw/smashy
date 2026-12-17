"use client";

import Hint from "@/components/ui/Hint";
import { useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";

const KEY = "smashy-spoiler-mode";
const ATTR = "data-spoiler-mode";

function apply(on: boolean) {
  if (on) document.documentElement.setAttribute(ATTR, "");
  else document.documentElement.removeAttribute(ATTR);
}

function subscribe(cb: () => void) {
  // Another tab flipped the switch: follow it here too.
  const sync = (e: StorageEvent) => {
    if (e.key === KEY) apply(e.newValue === "1");
  };
  window.addEventListener("storage", sync);
  window.addEventListener("storage", cb);
  window.addEventListener("smashy:spoiler-toggle", cb);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener("storage", cb);
    window.removeEventListener("smashy:spoiler-toggle", cb);
  };
}
const read = () => {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/** Spoiler mode: hide placements and set scores until tapped (this browser only). */
export default function SpoilerModeToggle() {
  const t = useT();
  const on = useSyncExternalStore(subscribe, read, () => false);
  const set = (next: boolean) => {
    try {
      if (next) window.localStorage.setItem(KEY, "1");
      else window.localStorage.removeItem(KEY);
    } catch {}
    apply(next);
    window.dispatchEvent(new Event("smashy:spoiler-toggle"));
  };
  return (
    <div className="flex items-center justify-between gap-4">
      {/* Round 1325: what the switch does is behind the "?" (outside the label, so tapping it doesn't flip the switch). */}
      <span className="flex items-center gap-2">
        <label htmlFor="spoiler-mode" className="cursor-pointer font-semibold">{t("people.spoiler.title")}</label>
        <Hint>{t("people.spoiler.body")}</Hint>
      </span>
      <input id="spoiler-mode" type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} className="h-5 w-5" />
    </div>
  );
}
