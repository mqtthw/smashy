"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { SetLink } from "@/lib/brackets/links";

/**
 * The lines of the bracket tree (round 1570): from each set to the set its winner plays next. Drawn
 * over the tree's own layout by measuring where the set boxes ended up (they carry `data-set`), so the
 * columns stay plain flex boxes. Put it inside the tree's `relative` wrapper. Measured again whenever
 * the wrapper changes size; a scaled (zoomed) wrapper is allowed for. `hot`: set ids whose joining lines
 * stand out (the sets of the player being looked for).
 */
export default function TreeLines({ links, hot = null }: { links: SetLink[]; hot?: Set<string> | null }) {
  const ref = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<{ key: string; d: string; hot: boolean }[]>([]);

  useLayoutEffect(() => {
    const svg = ref.current;
    const wrap = svg?.parentElement;
    if (!svg || !wrap) return;
    const measure = () => {
      const base = wrap.getBoundingClientRect();
      const scale = wrap.offsetWidth ? base.width / wrap.offsetWidth : 1;
      if (!scale) return;
      const boxes = new Map<string, DOMRect>();
      for (const el of wrap.querySelectorAll<HTMLElement>("[data-set]")) boxes.set(el.dataset.set!, el.getBoundingClientRect());
      const next: { key: string; d: string; hot: boolean }[] = [];
      for (const link of links) {
        const a = boxes.get(link.from);
        const b = boxes.get(link.to);
        if (!a || !b) continue;
        const r = (n: number) => Math.round(n * 2) / 2;
        const x1 = r((a.right - base.left) / scale);
        const y1 = r((a.top + a.height / 2 - base.top) / scale);
        const x2 = r((b.left - base.left) / scale);
        const y2 = r((b.top + b.height / 2 - base.top) / scale);
        const mid = r(x2 - Math.min(12, (x2 - x1) / 2));
        next.push({ key: `${link.from}>${link.to}`, d: `M${x1} ${y1}H${mid}V${y2}H${x2}`, hot: !!hot && hot.has(link.from) && hot.has(link.to) });
      }
      setPaths((before) => (before.length === next.length && before.every((p, i) => p.d === next[i].d && p.hot === next[i].hot && p.key === next[i].key) ? before : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [links, hot]);

  return (
    <svg ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" strokeWidth={1.5}>
      {paths.map((p) => !p.hot && <path key={p.key} d={p.d} className="stroke-line-strong" />)}
      {paths.map((p) => p.hot && <path key={p.key} d={p.d} className="stroke-brand" strokeWidth={2} />)}
    </svg>
  );
}
