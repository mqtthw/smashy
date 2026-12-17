"use client";

// Scrolls its parent into view once it shows (round 1259): a link like /games/melee?topic=di#topic-di opens that
// topic, but the topics stream in after the page starts, so the browser's own jump to #topic-di finds nothing yet.
import { useEffect, useRef } from "react";

export default function ScrollToMe() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current?.parentElement?.scrollIntoView({ block: "start" });
  }, []);
  return <span ref={ref} hidden />;
}
