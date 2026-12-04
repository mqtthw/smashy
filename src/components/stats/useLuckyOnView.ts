"use client";
// Shared by the Lucky Stats cards (rounds 1113 and 1116): fetch `url` only once `spot` scrolls near the screen, so a visit
// that never gets that far spends none of the free key's 300 lookups a day. Hands back whatever `read` makes of the
// answer (it must check every field: it's another site's data), or null while loading, on failure or with nothing.
import { useEffect, useRef, useState } from "react";

export function useLuckyOnView<T>(url: string, read: (json: unknown) => T | null) {
  const spot = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<T | null>(null);
  const readRef = useRef(read);
  useEffect(() => {
    readRef.current = read;
  });

  useEffect(() => {
    const el = spot.current;
    if (!el) return;
    let stop = false;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        fetch(url)
          .then((r) => (r.ok ? r.json() : null))
          .then((json) => {
            const got = json ? readRef.current(json) : null;
            if (!stop && got) setData(got);
          })
          .catch(() => {});
      },
      { rootMargin: "400px" },
    );
    seen.observe(el);
    return () => {
      stop = true;
      seen.disconnect();
    };
  }, [url]);

  return { spot, data };
}
