"use client";
// A small card that opens beside the thing you point at (rounds 1304 and 1305, docs/ui-ux-overhaul-plan.md):
// the part shared by <Term> (a Smash word and its meaning) and <Hint> (a "?" and a line or two). A mouse opens
// it by pointing, a keyboard by tabbing to it, a finger by tapping; Escape, a tap elsewhere or moving away
// closes it. The card may hold a link, so it stays open while the pointer or focus is inside it, and it moves
// itself back on screen when it would run off an edge.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Keep the card this far (px) from the screen's edges. */
const EDGE = 8;

export default function Pop({ button, buttonClass, label, children }: { button: ReactNode; buttonClass: string; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const [above, setAbove] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardId = useId();

  const show = () => {
    if (closing.current) clearTimeout(closing.current);
    setOpen(true);
  };
  function close() {
    setOpen(false);
    setShift(0);
    setAbove(false);
  }
  // A short wait, so the pointer can cross the gap between the button and its card.
  const hideSoon = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = setTimeout(close, 120);
  };
  useEffect(() => () => { if (closing.current) clearTimeout(closing.current); }, []);

  // Once it's drawn, nudge the card back on screen (by moving its left edge, not with `translate`: on a phone a
  // translated card still counted as running off the edge, and the page grew wider than the screen, round 1332): sideways if it runs off an edge, above the button if
  // there's no room under it.
  useLayoutEffect(() => {
    if (!open || !card.current) return;
    const r = card.current.getBoundingClientRect();
    const w = document.documentElement.clientWidth;
    let dx = 0;
    if (r.right > w - EDGE) dx = w - EDGE - r.right;
    if (r.left + dx < EDGE) dx = EDGE - r.left;
    setShift(dx);
    setAbove(r.bottom > window.innerHeight - EDGE && r.top - r.height > EDGE);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) close(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <span
      ref={wrap}
      className="pop"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") show(); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") hideSoon(); }}
      onFocus={show}
      onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget as Node | null)) close(); }}
    >
      <button type="button" className={buttonClass} aria-label={label} aria-expanded={open} aria-controls={open ? cardId : undefined} onClick={show}>
        {button}
      </button>
      {open && (
        // A link in the card takes you away: close behind it.
        <span ref={card} id={cardId} className={`pop-card ${above ? "pop-card-above" : ""}`} style={shift ? { left: `${shift}px` } : undefined} onClick={(e) => { if ((e.target as Element).closest("a")) close(); }}>
          {children}
        </span>
      )}
    </span>
  );
}
