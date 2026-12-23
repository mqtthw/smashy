"use client";

// "Ada wins the bracket", above a finished event's results (round 1625): the site's one cheer for a tournament. The
// champion gets the big sparks the first time they open it, and only then.
import { useEffect, useRef } from "react";
import Icon from "@/components/ui/Icon";
import { hitSpark } from "@/lib/hitSpark";

export default function ChampionLine({ text, mine, eventId }: { text: string; mine: boolean; eventId: string }) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!mine) return;
    const key = `smashy:cheered:${eventId}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      return; // storage blocked: no sparks rather than sparks on every visit
    }
    const id = setTimeout(() => {
      localStorage.setItem(key, "1");
      hitSpark(line.current, { big: true });
    }, 350);
    return () => clearTimeout(id);
  }, [mine, eventId]);
  return (
    <p ref={line} className="cheer card p-4 text-center text-xl font-bold wrap-anywhere">
      <Icon name="trophy" /> {text}
    </p>
  );
}
