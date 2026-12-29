"use client";
// A thread's text in a list, cut to four lines, with a "Show more" that opens the rest in place.
// It used to end in a bare "…" that looked like a button and did nothing (Matthew, 2026-12-28).
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/** `long`: the server's guess that the text won't fit, so the button is there from the start; measured once on screen. */
export default function LongText({ long, className = "", children }: { long: boolean; className?: string; children: React.ReactNode }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(long);

  useEffect(() => {
    const el = box.current;
    if (!el || open) return;
    // Measured again when the width changes or a hidden tab is shown (a hidden one has no height to measure).
    const watch = new ResizeObserver(() => {
      if (el.clientHeight > 0) setCut(el.scrollHeight > el.clientHeight + 1);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [open]);

  const show = () => {
    setOpen(true);
    box.current?.focus({ preventScroll: true }); // the button is about to go
  };

  return (
    <div className={className}>
      {/* The cut text opens on a tap too: people tap the "…" itself. The button below is the one for keyboards. */}
      <div
        ref={box}
        tabIndex={-1}
        className={`outline-none ${open ? "" : `line-clamp-4 ${cut ? "cursor-pointer" : ""}`}`}
        onClick={(e) => {
          if (open || !cut || (e.target as Element).closest("a, button")) return;
          if (window.getSelection()?.toString()) return; // they were selecting words
          show();
        }}
      >
        {children}
      </div>
      {cut && !open && (
        <button type="button" onClick={show} className="-mx-2 -mb-1 px-2 py-1.5 text-sm font-semibold text-brand hover:underline pointer-coarse:min-h-10">
          {t("feed.card.showMore")}
        </button>
      )}
    </div>
  );
}
