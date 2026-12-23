"use client";
// A replay clip on a post (round 1043). The card says what it is (the stage, the players in their port colours, how
// long); the clip and the characters load only when someone plays it, so scrolling the feed costs nothing extra.
import Icon from "@/components/ui/Icon";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { PORT_INK } from "@/lib/replayDraw";
import type { ReplayClipCard } from "@/lib/posts";
import { decodeClip } from "@/lib/replayClip";
import type { Watch } from "@/lib/replayWatch";
import { loadBrowserClient } from "@/lib/supabase/lazy";

const ClipPlayer = dynamic(() => import("./ClipPlayer"), { ssr: false, loading: () => <div className="aspect-[16/10] w-full rounded-lg bg-(--inset)" /> });

/** A clip's data from the database (the reader's own rights apply: the clip must be on a post they can see). */
export async function fetchClip(id: string): Promise<Watch | null> {
  const db = await loadBrowserClient();
  const { data } = await db.from("replay_clips").select("data").eq("id", id).maybeSingle();
  return data?.data ? decodeClip(data.data).catch(() => null) : null;
}

export function ClipPlayers({ clip }: { clip: Pick<ReplayClipCard, "players" | "stage" | "frames"> }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta">
      {clip.players.map((p, i) => (
        <span key={p.port} className="font-bold" style={{ color: PORT_INK[p.colour] ?? undefined }}>
          {i > 0 && <span className="font-normal text-muted">vs </span>}
          {p.name}
        </span>
      ))}
      <span className="text-muted">· {clip.stage} · {(clip.frames / 60).toFixed(1)}s</span>
    </span>
  );
}

export default function ReplayClipEmbed({ clip }: { clip: ReplayClipCard }) {
  const t = useT();
  const [state, setState] = useState<"card" | "loading" | "gone" | Watch>("card");
  const play = async () => {
    setState("loading");
    const w = await fetchClip(clip.id).catch(() => null);
    setState(w ?? "gone");
  };
  if (typeof state === "object") {
    return (
      <div className="flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
        <ClipPlayer watch={state} title={clip.title} />
        <Link href={`/clips/${clip.id}`} className="self-start text-meta font-semibold text-brand">{t("play.clip.open")}</Link>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (state === "card") play();
      }}
      className="group flex w-full items-center gap-3 rounded-lg border border-white/15 bg-(--inset) p-3 text-left"
    >
      <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[4px] bg-[var(--action)] text-xl text-white">
        {state === "loading" ? "…" : <Icon name="triangleRight" />}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-meta font-semibold uppercase tracking-wide text-muted">{t("play.clip.badge")}</span>
        <span className="truncate font-bold">{clip.title}</span>
        <ClipPlayers clip={clip} />
        {state === "gone" && <span className="text-meta text-danger">{t("play.clip.gone")}</span>}
      </span>
    </button>
  );
}
