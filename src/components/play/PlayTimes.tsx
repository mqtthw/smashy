"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { joinPlayTime, leavePlayTime, planPlayTime } from "@/app/play/actions";
import GameBadge from "@/components/GameBadge";
import EmptyNote from "@/components/social/EmptyNote";
import Avatar from "@/components/ui/Avatar";
import CopyButton from "@/components/ui/CopyButton";
import Hint from "@/components/ui/Hint";
import LocalTime from "@/components/ui/LocalTime";
import { GAMES } from "@/lib/games";
import { hitSpark } from "@/lib/hitSpark";
import { localInputValue, MAX_IN_A_TIME, PLAY_GAMES, PLAY_SKILLS, quickTimes, type PlayGame, type PlaySkill, type PlayTime } from "@/lib/playGames";
import { useT } from "@/lib/i18n/client";
import { useViewerLocale } from "@/lib/viewerTimeZone";
import OpenSlippi from "./OpenSlippi";
import { tryAction } from "./tryAction";
import { useNow } from "./useNow";

/**
 * "Pick a time" (round 1668): with few people on Smashy at once, two players who'd like a game rarely look at the
 * same moment. One sets a time, others press "I'm in", and everyone hears before it starts. `times` null: couldn't be read.
 */
export default function PlayTimes({ game, myGames, times, viewerId, serverNow }: { game: PlayGame | null; myGames: PlayGame[]; times: PlayTime[] | null; viewerId: string; serverNow: number }) {
  const t = useT();
  const now = useNow(serverNow);
  return (
    <section id="times" className="lobby scroll-mt-16">
      <h2 className="lobby-title">{t("playnow.times.title")} <Hint>{t("playnow.times.hint")}</Hint></h2>
      {times === null ? (
        <p className="text-sm text-muted">{t("common.offline")}</p>
      ) : times.length === 0 ? (
        <EmptyNote icon="calendar">{t("playnow.times.none")}</EmptyNote>
      ) : (
        <ul className="seats">
          {times.map((x) => <TimeRow key={x.id} time={x} viewerId={viewerId} now={now} showGame={!game} />)}
        </ul>
      )}
      <PlanForm key={game ?? "general"} game={game} myGames={myGames} />
    </section>
  );
}

function TimeRow({ time: x, viewerId, now, showGame }: { time: PlayTime; viewerId: string; now: number; showGame: boolean }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const mine = x.hostId === viewerId;
  const run = (action: () => Promise<{ error?: string }>) =>
    startTransition(async () => setError((await tryAction(action, t("common.offline"))).error ?? null));
  const codes = x.people.filter((p) => p.id !== viewerId && p.code);
  const full = x.people.length >= MAX_IN_A_TIME;
  return (
    <li className="lobby-row" data-on={x.joined || undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {showGame && <GameBadge game={x.game} />}
        <span className="min-w-0 flex-1 basis-40">
          <b className="block"><LocalTime iso={x.at} style="dayDateTime" /></b>
          <span className="block text-meta text-muted">
            {Date.parse(x.at) <= now && <>{t("playnow.times.started")} · </>}
            {t(`play.skill.${x.skill}`)}{x.region && <> · {x.region}</>}
          </span>
        </span>
        {x.joined ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (mine && x.people.length > 1 && !window.confirm(t("playnow.times.cancelConfirm"))) return;
              run(() => leavePlayTime(x.id));
            }}
            className="btn btn-sm btn-outline"
          >
            {t(mine ? "playnow.times.cancel" : "playnow.times.leave")}
          </button>
        ) : full ? (
          <span className="text-sm text-muted">{t("playnow.times.full")}</span>
        ) : (
          <button type="button" disabled={pending} onClick={(e) => { hitSpark(e.currentTarget); run(() => joinPlayTime(x.id)); }} className="btn btn-sm btn-primary">{t("playnow.times.join")}</button>
        )}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm" aria-label={t("playnow.times.in", { n: x.people.length })}>
        {x.people.map((p) => (
          <li key={p.id}>
            <Link href={`/u/${p.handle}`} className="inline-flex items-center gap-1.5 hover:underline"><Avatar name={p.tag} src={p.avatarUrl} size="sm" /> {p.tag}</Link>
          </li>
        ))}
      </ul>
      {codes.map((p) => (
        <p key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">{t("playnow.req.theirCode", { who: p.tag })}</span>
          <code className="code-plate break-all">{p.code}</code>
          <CopyButton text={p.code!} />
          {x.game === "melee" && <OpenSlippi code={p.code!} />}
        </p>
      ))}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </li>
  );
}

function PlanForm({ game: roomGame, myGames }: { game: PlayGame | null; myGames: PlayGame[] }) {
  const t = useT();
  const locale = useViewerLocale();
  // Opened by a press, so the times inside are always worked out in the browser, on the reader's own clock.
  const [offered, setOffered] = useState<{ quick: Date[]; min: string; max: string } | null>(null);
  const [when, setWhen] = useState(""); // as the date box holds it
  const [skill, setSkill] = useState<PlaySkill>("any");
  const [game, setGame] = useState<PlayGame>(roomGame ?? myGames[0] ?? "ultimate");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const open = () => {
    const now = new Date();
    const quick = quickTimes(now);
    setOffered({ quick, min: localInputValue(now), max: localInputValue(new Date(now.getTime() + 14 * 86_400_000)) });
    setWhen(localInputValue(quick[0]));
    setError(null);
  };
  if (!offered) return <button type="button" onClick={open} className="btn btn-lg btn-primary self-start">{t("playnow.times.plan")}</button>;

  const label = new Intl.DateTimeFormat(locale, { weekday: "short", hour: "numeric", minute: "2-digit" });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const at = new Date(when);
          const res = await tryAction(() => planPlayTime(game, Number.isNaN(at.getTime()) ? "" : at.toISOString(), skill), t("common.offline"));
          setError(res.error ?? null);
          if (!res.error) setOffered(null);
        });
      }}
      className="rise flex flex-col gap-3 text-sm"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{t("playnow.times.when")}</legend>
        <span className="flex flex-wrap gap-2">
          {offered.quick.map((d) => {
            const value = localInputValue(d);
            return <button key={value} type="button" aria-pressed={when === value} onClick={() => setWhen(value)} className="chip pick-time">{label.format(d)}</button>;
          })}
        </span>
        <label className="flex flex-col gap-1">
          <span className="text-muted">{t("playnow.times.other")}</span>
          <input type="datetime-local" required value={when} min={offered.min} max={offered.max} onChange={(e) => setWhen(e.target.value)} className="field" />
        </label>
      </fieldset>
      <div className={roomGame ? "" : "grid grid-cols-2 gap-2"}>
        {!roomGame && (
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t("play.host.game")}</span>
            <select value={game} onChange={(e) => setGame(e.target.value as PlayGame)} className="field">
              {PLAY_GAMES.map((g) => <option key={g} value={g}>{GAMES[g].short}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="font-semibold">{t("play.host.skill")}</span>
          <select value={skill} onChange={(e) => setSkill(e.target.value as PlaySkill)} className="field">
            {PLAY_SKILLS.map((s) => <option key={s} value={s}>{t(`play.skill.${s}`)}</option>)}
          </select>
        </label>
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="btn btn-md btn-primary">{t(pending ? "playnow.times.saving" : "playnow.times.save")}</button>
        <button type="button" onClick={() => setOffered(null)} className="btn btn-md btn-ghost">{t("common.cancel")}</button>
      </div>
    </form>
  );
}
