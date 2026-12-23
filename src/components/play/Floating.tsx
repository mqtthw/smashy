"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

const EDGE = 8; // px kept free at the screen's edges

/**
 * A small card beside the button before it, drawn above everything (round 1625). Inside the chat, a card placed
 * the ordinary way was cut off by the chat's own scrolling box. It opens under its button, or over it when there's
 * no room, and never past the screen's edge. It stays inside its parent in the page, so Tab goes into it and
 * useDismiss still knows a click in it from a click outside.
 */
export default function Floating({ align = "left", label, className, children }: { align?: "left" | "right"; label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const anchor = el?.parentElement;
    if (!el || !anchor) return;
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      const left = align === "right" ? a.right - w : a.left;
      const under = a.bottom + 4;
      const over = a.top - h - 4;
      const top = under + h > window.innerHeight - EDGE && over >= EDGE ? over : Math.min(under, window.innerHeight - EDGE - h);
      el.style.left = `${Math.max(EDGE, Math.min(left, document.documentElement.clientWidth - EDGE - w))}px`;
      el.style.top = `${Math.max(EDGE, top)}px`;
    };
    try {
      el.showPopover?.();
    } catch {} // already open
    place();
    const size = new ResizeObserver(place); // the card grows when its player arrives
    size.observe(el);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [align]);
  return (
    <span ref={ref} popover="manual" role="group" aria-label={label} style={{ position: "fixed", right: "auto", bottom: "auto", margin: 0 }} className={`menu-pop ${className}`}>
      {children}
    </span>
  );
}
