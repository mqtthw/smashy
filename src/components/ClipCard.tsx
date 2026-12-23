"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/**
 * A short gameplay clip that loops silently while it's on screen (round 914), with who posted it under
 * it. It only loads once it's near the screen and pauses when scrolled away, so a page of them costs a
 * phone little. People who ask their device for less motion get the still picture and the video's own
 * controls instead. Tapping the clip pauses or resumes it.
 */
export default function ClipCard({ src, poster, width, height, caption, by, href, label }: { src: string; poster: string; width: number; height: number; caption: string; by: string; href: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  // The still picture waits until the clip is a screen or so away (round 1625): a browser fetches every poster on
  // the page at once otherwise. The box keeps its size from width and height.
  const [near, setNear] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v || near) return;
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: "800px" });
    watch.observe(v);
    return () => watch.disconnect();
  }, [near]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      v.controls = true;
      return;
    }
    const watch = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) void v.play().catch(() => {});
        else v.pause();
      },
      { rootMargin: "100px" },
    );
    watch.observe(v);
    return () => watch.disconnect();
  }, []);

  return (
    <figure className="clip-tile">
      <video
        ref={ref}
        src={src}
        poster={near ? poster : undefined}
        width={width}
        height={height}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        onClick={(e) => (e.currentTarget.paused ? void e.currentTarget.play().catch(() => {}) : e.currentTarget.pause())}
        className="max-h-72 w-full cursor-pointer rounded-[4px] bg-black object-contain"
      />
      <figcaption className="px-3 py-2 text-meta text-muted">
        {caption && <span className="text-foreground">{caption} · </span>}
        <Link href={href} className="inline-block py-0.5 hover:underline">{by}</Link>
      </figcaption>
    </figure>
  );
}
