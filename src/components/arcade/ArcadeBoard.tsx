"use client";
// A day's leaderboard for a daily Arcade game (round 1372, lib/arcadeScores.ts): shown once the day's run is over.
// A signed-in player's own score is saved first (once; the database keeps the first), then the day's best twenty are
// read, and their streak of days played, which follows them across devices. Guests see the board and a way in.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { puzzleTries, readBoard, readStreak, saveScore, type BoardRow, type ScoreGame } from "@/lib/arcadeScores";
import { loadBrowserClient, maybeSignedIn } from "@/lib/supabase/lazy";

type State = { rows: BoardRow[]; me: string | null; streak: number };

export default function ArcadeBoard({ game, day, total, mine, tries = false }: { game: ScoreGame; day: number; total: number; /** My finished score for this day, to save; null when this isn't today's own run. */ mine: number | null; /** A guessing puzzle: scores show as the tries taken. */ tries?: boolean }) {
  const t = useT();
  const [state, setState] = useState<State | null>(null);
  useEffect(() => {
    let on = true;
    (async () => {
      const client = await loadBrowserClient();
      let me: string | null = null;
      if (maybeSignedIn()) me = (await client.auth.getUser()).data.user?.id ?? null;
      if (me && mine !== null) await saveScore(client, me, game, day, mine, total);
      const [rows, streak] = await Promise.all([readBoard(client, game, day), me ? readStreak(client, me, game, day) : 0]);
      if (on) setState({ rows, me, streak });
    })().catch(() => {
      if (on) setState(null); // round 1625: no board, rather than "Nobody on the board yet" when it couldn't be read
    });
    return () => {
      on = false;
    };
  }, [game, day, total, mine]);

  if (!state) return null;
  const { rows, me, streak } = state;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="font-bold">{t("history.arcade.board.title", { n: day })}</p>
      {rows.length === 0 ? (
        <p className="text-muted">{t("history.arcade.board.empty")}</p>
      ) : (
        <ol className="flex flex-col gap-0.5">
          {rows.map((r, i) => (
            <li key={r.userId} className={`flex items-center justify-between gap-3 ${r.userId === me ? "font-bold" : ""}`}>
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-right tabular-nums text-muted">{i + 1}</span>
                <Link href={`/u/${r.handle}`} className="truncate hover:underline">{r.tag}</Link>
              </span>
              <span className="tabular-nums">{tries ? (puzzleTries(r.score, total) === null ? <Icon name="close" /> : t("history.arcade.board.tries", { n: puzzleTries(r.score, total) ?? 0 })) : `${r.score}/${total}`}</span>
            </li>
          ))}
        </ol>
      )}
      {me && streak > 0 && <p className="text-muted">{t("history.arcade.board.streak", { n: streak })}</p>}
      {!me && <p><Link prefetch={false} href={`/signin?next=${encodeURIComponent(typeof location === "undefined" ? "/arcade" : location.pathname + location.search)}`} className="font-semibold text-brand">{t("history.arcade.board.join")} <Icon name="arrowRight" /></Link></p>}
      <p className="text-meta text-muted">{t("history.arcade.board.note")}</p>
    </div>
  );
}
