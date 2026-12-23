"use client";

import Icon from "@/components/ui/Icon";
import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import DragScroll from "./DragScroll";
import { useT } from "@/lib/i18n/client";

const MAX = 1.5;
const STEP = 1.3;
const PHONE_START = 0.72;

/**
 * The bracket tree's window (round 1571): a drag-and-scroll area that can also zoom, like a map. Pinch
 * with two fingers, hold Ctrl and turn the wheel (a trackpad pinch), or use the − / + buttons; "See
 * all" shrinks the tree until the whole of it fits. Zooming keeps the point under the fingers (or the
 * middle of the window) where it was.
 *
 * The tree is scaled with a transform inside a box of the scaled size, so scrolling, the lines
 * (TreeLines measures the scale) and "Find a player" all keep working in screen pixels. The zoom lives
 * here, not in BracketView: a pinch redraws this wrapper only, not every set. `fill`: take all the room
 * the parent (a flex column) has left, for full screen; otherwise the height comes from `className`.
 */
const ZoomPan = forwardRef<HTMLDivElement, { className?: string; children: ReactNode; label: string; fill?: boolean }>(function ZoomPan({ className = "", children, label, fill = false }, ref) {
  const t = useT();
  const scroller = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const wanted = useRef(1); // the zoom asked for last (ahead of `zoom` between an event and its redraw)
  const applied = useRef(1); // the zoom the scroll position on screen belongs to
  // The point of the tree to hold still through the next redraw, and where in the window it sits.
  const hold = useRef<{ cx: number; cy: number; fx: number; fy: number } | null>(null);

  // The tree's own size, unscaled (a transform doesn't change offsetWidth).
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const read = () => setNatural((was) => (was && was.w === el.offsetWidth && was.h === el.offsetHeight ? was : { w: el.offsetWidth, h: el.offsetHeight }));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The zoom at which the whole tree fits the window (never above full size).
  const [fit, setFit] = useState(1);
  const fitNow = useRef(1);
  const opened = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !natural || !natural.w || !natural.h) return;
    const read = () => {
      // The window is as tall as its CSS max-height allows, whatever it happens to hold right now.
      const cap = parseFloat(getComputedStyle(el).maxHeight);
      const room = Number.isFinite(cap) ? cap - (el.offsetHeight - el.clientHeight) : el.clientHeight;
      fitNow.current = Math.min(1, el.clientWidth / natural.w, room / natural.h);
      setFit(fitNow.current);
      // A smaller tree took its place (the other side of the bracket): never smaller than "See all".
      if (wanted.current < fitNow.current) {
        wanted.current = fitNow.current;
        setZoom(fitNow.current);
      }
    };
    read();
    // A phone opens a big tree a little smaller, so two rounds and the lines between them show.
    if (!opened.current) {
      opened.current = true;
      if (window.innerWidth < 640 && fitNow.current < PHONE_START) {
        wanted.current = PHONE_START;
        setZoom(PHONE_START);
      }
    }
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, [natural, fill]);

  const zoomTo = useCallback(
    (next: number, at?: { x: number; y: number }) => {
      const el = scroller.current;
      if (!el) return;
      const target = Math.min(MAX, Math.max(fitNow.current, next));
      if (target === wanted.current) return;
      const fx = at ? at.x : el.clientWidth / 2;
      const fy = at ? at.y : el.clientHeight / 2;
      // Several events can arrive before one redraw: keep holding the same point of the tree.
      hold.current = hold.current ? { ...hold.current, fx, fy } : { cx: (el.scrollLeft + fx) / applied.current, cy: (el.scrollTop + fy) / applied.current, fx, fy };
      wanted.current = target;
      setZoom(target);
    },
    [],
  );

  useLayoutEffect(() => {
    const el = scroller.current;
    const h = hold.current;
    applied.current = zoom;
    hold.current = null;
    if (!el || !h) return;
    el.scrollLeft = h.cx * zoom - h.fx;
    el.scrollTop = h.cy * zoom - h.fy;
  }, [zoom]);

  // Pinch and Ctrl + wheel. Not React's own handlers: these must be able to stop the browser's page zoom.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let pinch: { d: number; z: number } | null = null;
    const spread = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const start = (e: TouchEvent) => {
      pinch = e.touches.length === 2 ? { d: spread(e) || 1, z: wanted.current } : null;
    };
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomTo((pinch.z * spread(e)) / pinch.d, {
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - box.left,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - box.top,
      });
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomTo(wanted.current * Math.exp(-e.deltaY * 0.01), { x: e.clientX - box.left, y: e.clientY - box.top });
    };
    const noPageZoom = (e: Event) => e.preventDefault(); // iPhone Safari's own pinch event
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", noPageZoom);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", noPageZoom);
    };
  }, [zoomTo]);

  const fits = fit >= 1; // small enough to show whole at full size: nothing to zoom out to
  const atFit = !fits && zoom <= fit + 0.001;
  const button = "flex h-9 min-w-9 items-center justify-center rounded-[3px] bg-[var(--btn-quiet)] px-2 text-meta font-semibold hover:bg-[var(--btn-quiet-hi)] disabled:opacity-40";
  return (
    <div className={`relative mt-2 ${fill ? "min-h-0 flex-1" : ""}`}>
      <DragScroll
        ref={(el) => {
          scroller.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        label={label}
        className={`touch-pan-x touch-pan-y ${fill ? "h-full" : ""} ${className}`}
      >
        <div className="relative min-w-full" style={natural ? { width: natural.w * zoom, height: natural.h * zoom } : undefined}>
          <div ref={inner} className={`w-max origin-top-left ${natural ? "absolute left-0 top-0" : ""}`} style={zoom === 1 ? undefined : { transform: `scale(${zoom})` }}>
            {children}
          </div>
        </div>
      </DragScroll>
      {!fits && (
        <div role="group" aria-label={t("hostbracket.view.zoom")} className="absolute bottom-2 right-2 z-[4] flex gap-1 print:hidden">
          <button type="button" className={button} onClick={() => zoomTo(wanted.current / STEP)} disabled={atFit} aria-label={t("hostbracket.view.zoomOut")} title={t("hostbracket.view.zoomOut")}><Icon name="minus" /></button>
          <button type="button" className={button} onClick={() => zoomTo(wanted.current * STEP)} disabled={zoom >= MAX} aria-label={t("hostbracket.view.zoomIn")} title={t("hostbracket.view.zoomIn")}><Icon name="plus" /></button>
          <button type="button" className={button} onClick={() => zoomTo(atFit ? 1 : fit)}>{atFit ? t("hostbracket.view.zoomFull") : t("hostbracket.view.zoomAll")}</button>
        </div>
      )}
    </div>
  );
});

export default ZoomPan;
