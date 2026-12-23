"use client";
// A clip page's player (round 1043): unpacks the clip that came with the page and plays it.
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { decodeClip } from "@/lib/replayClip";
import type { Watch } from "@/lib/replayWatch";
import ClipPlayer from "./ClipPlayer";

export default function ClipView({ data, title }: { data: string; title: string }) {
  const t = useT();
  const [watch, setWatch] = useState<Watch | null | "bad">(null);
  useEffect(() => {
    let live = true;
    decodeClip(data).then(
      (w) => live && setWatch(w),
      () => live && setWatch("bad"),
    );
    return () => {
      live = false;
    };
  }, [data]);
  if (watch === "bad") return <p className="card p-4 text-sm text-danger">{t("play.clip.bad")}</p>;
  if (!watch) return <div className="aspect-[16/10] w-full animate-pulse rounded-[4px] bg-(--inset)" />;
  return <ClipPlayer watch={watch} title={title} />;
}
