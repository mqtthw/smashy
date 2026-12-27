"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { answerPlayRequest, cancelPlayRequest, playRequestCodes, savePlayCode, setLooking } from "@/app/play/actions";
import EmptyNote from "@/components/social/EmptyNote";
import Avatar from "@/components/ui/Avatar";
import CopyButton from "@/components/ui/CopyButton";
import LocalTime from "@/components/ui/LocalTime";
import { GAMES } from "@/lib/games";
import { liveRefresh } from "@/lib/liveRefresh";
import { LOOKING_MINUTES, type Looker, type MyPlaySettings, type PlayFriend, type PlayGame, type PlayRequest } from "@/lib/playGames";
import { subscribeAsUser } from "@/lib/supabase/realtime";
import { useT } from "@/lib/i18n/client";
import { hitSpark } from "@/lib/hitSpark";
import AskToPlayButton from "./AskToPlayButton";
import PushToggle from "@/components/push/PushToggle";
import Icon from "@/components/ui/Icon";
import OpenSlippi from "./OpenSlippi";
import PingToggle from "./PingToggle";
import { rememberCode } from "./savedCode";
import { tryAction } from "./tryAction";
import { useNow } from "./useNow";
import Hint from "@/components/ui/Hint";

/**
 * "Right now", the top of the Play tab: play requests (live), the "I want to play" button, everyone else who
 * pressed theirs, and the open lobbies (`children`). Round 1668: it used to show you to friends only, and new
 * members have none, so it did nothing for them. With nobody on, it offers an alert for when somebody is.
 * `looking` null: couldn't be read.
 */
export default function PlayNow({
  game, myGames, requests, friends, looking: board, lobbiesOpen, settings, viewerId, serverNow, children,
}: {
  game: PlayGame | null; // null in General
  myGames: PlayGame[];
  requests: PlayRequest[];
  friends: PlayFriend[];
  looking: Looker[] | null;
  lobbiesOpen: boolean;
  settings: MyPlaySettings;
  viewerId: string;
  serverNow: number;
  children?: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const now = useNow(serverNow, 15000);

  const looking = (board ?? []).filter((l) => Date.parse(l.until) > now);
  const iAmOn = !!settings.lookingUntil && Date.parse(settings.lookingUntil) > now;
  const anyone = looking.length > 0 || iAmOn;

  // A request to you, or an answer to yours, shows up without reloading (in a background tab, once it's looked at).
  // Who wants to play isn't sent live, so while you or anyone else does, look again every minute.
  useEffect(() => {
    const every = anyone ? 60_000 : 0;
    const live = liveRefresh({ refresh: () => router.refresh(), settleMs: 400, jitterMs: 0, minGapMs: 3_000, connectedEveryMs: every, offlineEveryMs: every, catchUpAfterMs: every || Infinity });
    const stop = subscribeAsUser((supabase) =>
      // The random part: coming back quickly, the old channel of the same name may still be closing.
      supabase.channel(`play-requests-${viewerId}-${Math.random().toString(36).slice(2)}`).on("postgres_changes", { event: "*", schema: "public", table: "play_requests" }, live.onChange),
    );
    document.addEventListener("visibilitychange", live.onVisible);
    return () => {
      live.stop();
      document.removeEventListener("visibilitychange", live.onVisible);
      stop();
    };
  }, [router, viewerId, anyone]);

  // Coming back to Play (Back, or a link soon after leaving) shows the page as it was, and nothing was listening
  // meanwhile: load it again once. That brings the requests, the lobbies and the chat.
  const madeAt = useRef(serverNow);
  useEffect(() => {
    madeAt.current = serverNow;
  }, [serverNow]);
  const shownBefore = useRef(false);
  useEffect(() => {
    if (shownBefore.current || Date.now() - madeAt.current > 10_000) router.refresh();
    shownBefore.current = true;
  }, [router]);

  // What needs an answer comes first, then the matches to go and play, then the ones you're waiting on (round 1625).
  const order = (r: PlayRequest) => (r.status === "accepted" ? 1 : r.incoming ? 0 : 2);
  const live = requests.filter((r) => r.status === "accepted" || Date.parse(r.expiresAt) > now).sort((a, b) => order(a) - order(b));
  const asked = new Set(live.filter((r) => r.status === "pending" && !r.incoming).map((r) => r.other.id));
  const news = live
    .filter((r) => r.status === "accepted" || r.incoming)
    .map((r) => t(r.status === "accepted" ? "playnow.req.ready" : "playnow.req.incoming", { who: r.other.tag, game: GAMES[r.game].short }));
  const friendIds = new Set(friends.map((f) => f.id));
  const lookers = [...looking].sort((a, b) => Number(friendIds.has(b.id)) - Number(friendIds.has(a.id)));
  const others = friends.filter((f) => !looking.some((l) => l.id === f.id));
  const friendGames = game ? [game, ...myGames.filter((g) => g !== game)] : myGames;
  const alertGame = game ?? myGames[0] ?? null;
  const alertsOn = !!alertGame && settings.pingGames.includes(alertGame);

  return (
    <section id="requests" className="lobby scroll-mt-16">
      <h2 className="lobby-title">{t("playnow.title")}</h2>

      {/* Read aloud when a request or a yes comes in; the rows themselves count down, so they aren't. */}
      <p role="status" className="sr-only">{news.join(". ")}</p>
      {live.length > 0 && (
        <ul className="flex flex-col gap-2">
          {live.map((r) => <RequestRow key={r.id} r={r} now={now} myCode={settings.codes[r.game] ?? ""} />)}
        </ul>
      )}

      <LookingSwitch game={game ?? myGames[0] ?? "ultimate"} settings={settings} now={now} />

      {board === null ? (
        <p className="text-sm text-muted">{t("common.offline")}</p>
      ) : lookers.length > 0 ? (
        <ul className="seats">
          {lookers.map((l) => (
            <li key={l.id} className="seat" data-on>
              <Link href={`/u/${l.handle}`} className="flex min-w-0 flex-1 items-center gap-2">
                <Avatar name={l.tag} src={l.avatarUrl} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{l.tag}</span>
                  <span className="block text-xs text-muted">
                    <span className="text-success">{t("playnow.friends.looking", { game: GAMES[l.game].short })}</span>
                    {friendIds.has(l.id) && <> · {t("playnow.friends.friend")}</>}
                    {l.region && <> · {l.region}</>}
                  </span>
                </span>
              </Link>
              {/* While your question is open they can't be asked again; the row above has the time left and Cancel. */}
              {asked.has(l.id) ? <span className="text-sm text-muted">{t("playnow.ask.sent")}</span> : <AskToPlayButton to={l.id} games={[l.game]} className="btn btn-sm btn-inverse" />}
            </li>
          ))}
        </ul>
      ) : (
        !iAmOn && !lobbiesOpen && <EmptyNote icon="gamepad">{t("playnow.now.none")}</EmptyNote>
      )}
      {children}

      {alertGame && (
        <div className="flex flex-col items-start gap-2">
          <PingToggle game={alertGame} on={alertsOn} />
          {/* On, but this device can't show them yet: offer that too (it hides itself once it's on). */}
          {alertsOn && <div className="w-full"><PushToggle compact /></div>}
        </div>
      )}

      {others.length > 0 && (
        <details className="play-more">
          <summary>{t("playnow.friends.title")} ({others.length}) <Icon name="chevronDown" /></summary>
          <ul className="seats">
            {others.slice(0, 30).map((f) => (
              <li key={f.id} className="seat">
                <Link href={`/u/${f.handle}`} className="flex min-w-0 flex-1 items-center gap-2">
                  <Avatar name={f.tag} src={f.avatarUrl} />
                  <span className="min-w-0 truncate font-semibold">{f.tag}</span>
                </Link>
                {asked.has(f.id) ? <span className="text-sm text-muted">{t("playnow.ask.sent")}</span> : friendGames.length > 0 && <AskToPlayButton to={f.id} games={friendGames} className="btn btn-sm btn-outline" />}
              </li>
            ))}
          </ul>
        </details>
      )}
      {/* key: the code box belongs to its game (it kept showing Melee's code after moving to the Ultimate tab, round 1625). */}
      {game && (
        <details className="play-more">
          <summary>{t(`play.code.${game}`)}{settings.codes[game] && <code className="code-plate">{settings.codes[game]}</code>} <Icon name="chevronDown" /></summary>
          <MyCode key={game} game={game} saved={settings.codes[game] ?? ""} />
        </details>
      )}
    </section>
  );
}

function RequestRow({ r, now, myCode }: { r: PlayRequest; now: number; myCode: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const game = GAMES[r.game].short;
  const minsLeft = Math.min(15, Math.max(1, Math.round((Date.parse(r.expiresAt) - now) / 60000)));
  const run = (action: () => Promise<{ error?: string } | void>) =>
    startTransition(async () => {
      const res = await tryAction(action, t("common.offline"));
      setError(res?.error ?? null);
    });
  const answer = (accept: boolean) => run(() => answerPlayRequest(r.id, accept));

  return (
    <li className="rise play-request" data-now={r.status === "accepted" || r.incoming || undefined}>
      <p className="flex items-center gap-2 text-sm">
        <Avatar name={r.other.tag} src={r.other.avatarUrl} size="sm" />
        <span className="min-w-0 flex-1 break-words">
          {r.status === "accepted"
            ? t("playnow.req.ready", { who: r.other.tag, game })
            : r.incoming
              ? t("playnow.req.incoming", { who: r.other.tag, game })
              : t("playnow.req.outgoing", { who: r.other.tag, game })}
          {r.status === "pending" && <span className="text-muted"> · {t("playnow.req.minsLeft", { n: minsLeft })}</span>}
        </span>
      </p>
      {r.status === "pending" && r.incoming && (
        <span className="flex gap-2">
          <button type="button" disabled={pending} onClick={(e) => { hitSpark(e.currentTarget); answer(true); }} className="btn btn-md btn-primary">{t("playnow.req.accept")}</button>
          <button type="button" disabled={pending} onClick={() => answer(false)} className="btn btn-md btn-outline">{t("playnow.req.decline")}</button>
        </span>
      )}
      {r.status === "pending" && !r.incoming && (
        <button type="button" disabled={pending} onClick={() => run(() => cancelPlayRequest(r.id))} className="-my-1 self-start py-1 text-xs text-muted underline">
          {t("playnow.req.cancel")}
        </button>
      )}
      {r.status === "accepted" && <Codes r={r} myCode={myCode} />}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </li>
  );
}

/**
 * After a yes: their code (to type in) and yours (so you can check they have the right one). `myCode`: your saved
 * code, so saving one asks again at once. Until theirs is there (or while it can't be read), it asks every 15 seconds.
 */
function Codes({ r, myCode }: { r: PlayRequest; myCode: string }) {
  const t = useT();
  const [codes, setCodes] = useState<{ theirs: string | null; mine: string | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    const ask = () =>
      playRequestCodes(r.id).then(
        (c) => {
          if (gone) return;
          setFailed(c === "failed");
          if (c === "failed") return; // what's on screen stays
          const theirs = c && (r.incoming ? c.from : c.to);
          if (theirs) clearInterval(timer);
          setCodes({ theirs, mine: c && (r.incoming ? c.to : c.from) });
        },
        () => {
          if (!gone) setFailed(true);
        },
      );
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void ask();
    }, 15_000);
    void ask();
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [r.id, r.incoming, myCode]);
  if (!codes) return failed ? <p className="text-sm text-muted">{t("common.offline")}</p> : null;
  return (
    <div className="flex flex-col gap-1 text-sm">
      {codes.theirs ? (
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-muted">{t("playnow.req.theirCode", { who: r.other.tag })}</span>
          <code className="code-plate text-base break-all">{codes.theirs}</code>
          <CopyButton text={codes.theirs} />
          {r.game === "melee" && <OpenSlippi code={codes.theirs} />}
        </span>
      ) : (
        <span className="text-muted">
          {t("playnow.req.noCode", { who: r.other.tag })} <Link href={`/u/${r.other.handle}`} className="link">{t("playnow.req.messageThem")}</Link>
        </span>
      )}
      {!codes.mine && <span className="text-xs text-muted">{t("playnow.req.saveYours")}</span>}
      {r.game === "melee" && codes.theirs && <span className="text-xs text-muted [@media(hover:none)]:hidden">{t("playnow.slippi.how")}</span>}
    </div>
  );
}

function LookingSwitch({ game, settings, now }: { game: PlayGame; settings: MyPlaySettings; now: number }) {
  const t = useT();
  const [minutes, setMinutes] = useState<number>(60);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const run = (g: string, m: number) => {
    pressed.current = true;
    startTransition(async () => {
      const res = await tryAction(() => setLooking(g, m), t("common.offline"));
      setError(res.error ?? null);
      if (res.error) pressed.current = false;
    });
  };

  // It goes off on screen when its time is up, not at the next visit (round 1625).
  const left = settings.lookingGame && settings.lookingUntil ? Date.parse(settings.lookingUntil) - now : 0;
  const on = left > 0;
  // The button you pressed gives way to the other one: keep the keyboard on it.
  useEffect(() => {
    if (pressed.current) button.current?.focus({ preventScroll: true });
    pressed.current = false;
  }, [on]);

  return (
    <div className="flex flex-col gap-1">
      {on && settings.lookingGame && settings.lookingUntil ? (
        <p className="rise looking-on">
          <span aria-hidden="true" className="hit-pop inline-block h-2 w-2 rounded-full bg-success" />
          <span id="looking-state" className="min-w-0 flex-1 basis-40">
            {t("playnow.looking.on", { game: GAMES[settings.lookingGame].short })} <LocalTime iso={settings.lookingUntil} style="time" />
            <span className="text-muted"> · {t("playnow.req.minsLeft", { n: Math.max(1, Math.round(left / 60000)) })}</span>
          </span>
          <button ref={button} type="button" disabled={pending} aria-describedby="looking-state" onClick={() => run("", 0)} className="btn btn-sm btn-outline">{t("playnow.looking.stop")}</button>
        </p>
      ) : (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <button ref={button} type="button" disabled={pending} onClick={() => run(game, minutes)} className="btn btn-lg btn-primary">
            {t("playnow.looking.start", { game: GAMES[game].short })}
          </button>
          <span className="flex items-center gap-2">
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-label={t("playnow.looking.for")} className="field min-h-12 py-1">
              {LOOKING_MINUTES.map((m) => <option key={m} value={m}>{m < 60 ? t("playnow.looking.mins", { n: m }) : t("playnow.looking.hours", { n: m / 60 })}</option>)}
            </select>
            <Hint>{t("playnow.looking.note")}</Hint>
          </span>
        </p>
      )}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}

function MyCode({ game, saved }: { game: PlayGame; saved: string }) {
  const t = useT();
  const [code, setCode] = useState(saved);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await tryAction(() => savePlayCode(game, code), t("common.offline"));
          if (!res.error) rememberCode(game, code.trim());
          setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: t("playnow.code.saved") });
        });
      }}
      className="flex flex-col gap-1"
    >
      <span className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`play-code-${game}`}>{t(`play.code.${game}`)}</label>
        {game !== "melee" && <span className="text-meta text-muted">{t("playnow.code.fresh")}</span>}
        <Hint>{t("playnow.code.note")}</Hint>
      </span>
      <span className="flex gap-2">
        <input
          id={`play-code-${game}`}
          value={code}
          onChange={(e) => { setCode(e.target.value); setMsg(null); }}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={t("playnow.code.placeholder")}
          className="min-w-0 flex-1 field font-mono"
        />
        <button disabled={pending || code.trim() === saved} className="btn btn-md btn-outline">{t("playnow.code.save")}</button>
      </span>
      <p role="status" className={`text-xs empty:hidden ${msg?.ok ? "text-muted" : "text-danger"}`}>{msg?.text}</p>
    </form>
  );
}
