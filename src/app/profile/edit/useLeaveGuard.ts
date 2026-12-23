"use client";
import { useEffect, useRef, type RefObject } from "react";

const read = (form: HTMLFormElement) => JSON.stringify([...new FormData(form)]);

/**
 * Asks before someone leaves a form with changes they haven't saved (round 1625): closing or reloading the tab, and
 * tapping a link to another page. The browser's own back button inside the site can't be stopped, so it isn't covered.
 */
export function useLeaveGuard(form: RefObject<HTMLFormElement | null>, saving: boolean, question: string) {
  const start = useRef<string | null>(null);
  useEffect(() => {
    if (form.current) start.current ??= read(form.current);
  }, [form]);
  useEffect(() => {
    const changed = () => !saving && !!form.current && start.current !== null && read(form.current) !== start.current;
    const onUnload = (e: BeforeUnloadEvent) => {
      if (changed()) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // Links that keep this page open (a new tab, a download, a spot on this page) are fine.
      if (!link || link.target === "_blank" || link.hasAttribute("download") || link.origin !== location.origin || link.pathname === location.pathname) return;
      if (changed() && !window.confirm(question)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("click", onClick, true); // before the site's own link handling
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [form, saving, question]);
}
