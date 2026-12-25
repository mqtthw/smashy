"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import EmptyNote from "@/components/social/EmptyNote";
import CopyButton from "@/components/ui/CopyButton";
import { closeLobby } from "@/app/play/actions";
import GameBadge from "@/components/GameBadge";
import { liveRefresh } from "@/lib/liveRefresh";
import type { Lobby } from "@/lib/play";
import { subscribeAsUser } from "@/lib/supabase/realtime";
import LiveReportButton from "./LiveReportButton";
import OpenSlippi from "./OpenSlippi";
import PlayerName from "./PlayerName";
import { runAction } from "@/components/ui/Toaster";
import { isPlayGame } from "@/lib/playGames";
import { useNow } from "./useNow";
import { useT } from "@/lib/i18n/client";

export default function LobbyList({ lobbies, viewerId, serverNow }: { lobbies: Lobby[] | null; viewerId: string; serverNow: number }) {
  const router = useRouter();
  const now = useNow(serverNow);
  const [pending, startTransition] = useTransition();
  const t = useT();

  // Refresh the list when a lobby opens. Nobody but its host hears that one closed (a closed lobby is hidden from
  // everyone else, so the database sends them nothing): while the list has someone else's, look again every minute.
  const others = !!lobbies?.some((l) => l.hostId !== viewerId && Date.parse(l.closesAt) > now);
  useEffect(() => {
    const every = others ? 60_000 : 0;
    const live = liveRefresh({ refresh: () => router.refresh(), settleMs: 400, jitterMs: 0, minGapMs: 3_000, connectedEveryMs: every, offlineEveryMs: every, catchUpAfterMs: every || Infinity });
    const stop = subscribeAsUser((supabase) =>
      // The random part: this runs again when `others` changes, while the old channel may still be closing.
      supabase.channel(`lobbies-${Math.random().toString(36).slice(2)}`).on("postgres_changes", { event: "*", schema: "public", table: "lobbies" }, live.onChange),
    );
    document.addEventListener("visibilitychange", live.onVisible);
    return () => {
      live.stop();
      document.removeEventListener("visibilitychange", live.onVisible);
      stop();
    };
  }, [router, others]);

  if (!lobbies) return <p className="px-4 py-3 text-sm text-muted">{t("common.offline")}</p>;
  const open = lobbies.filter((l) => Date.parse(l.closesAt) > now);
  if (open.length === 0) return <EmptyNote icon="gamepad">{t("play.lobbies.none")}</EmptyNote>;

  return (
    <ul className="divide-y divide-line border-t border-line">
      {open.map((l) => {
        const minsLeft = Math.max(1, Math.round((Date.parse(l.closesAt) - now) / 60000));
        const mine = l.hostId === viewerId;
        return (
          <li key={l.id} className={`flex flex-col gap-1.5 px-4 py-3 ${mine ? "rise" : ""}`}>
            <div className="flex items-center gap-2">
              <GameBadge game={l.game} />
              <p className="min-w-0 flex-1 font-semibold break-words">{l.title}</p>
              <span className="shrink-0 text-xs text-muted">{t("play.lobbies.left", { time: minsLeft >= 60 ? `${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m` : `${minsLeft}m` })}</span>
            </div>
            {/* The host's name opens their card: their profile and "Ask to play" (round 1625). */}
            <p className="text-xs text-muted">
              <PlayerName id={l.hostId} tag={l.hostTag} game={isPlayGame(l.game) ? l.game : null} mine={mine} /> · {l.region} · {t(`play.mode.${l.mode}`)} · {t(`play.skill.${l.skill}`)}
            </p>
            {l.notes && <p className="text-sm break-words">{l.notes}</p>}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">{t(`play.code.${l.game}`)}:</span>
              <code className="code-plate break-all">{l.connectInfo}</code>
              <CopyButton text={l.connectInfo} />
              {l.game === "melee" && !mine && <OpenSlippi code={l.connectInfo} />}
              <span className="ml-auto">
                {mine ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      if (!window.confirm(t("play.lobbies.closeConfirm"))) return;
                      startTransition(async () => void (await runAction(() => closeLobby(l.id))));
                    }}
                    className="tap -my-1 py-1 text-xs text-muted underline"
                  >
                    {t("play.lobbies.close")}
                  </button>
                ) : (
                  <LiveReportButton kind="lobby" targetId={l.id} className="tap text-xs text-muted hover:text-brand" />
                )}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
