"use client";
// "Find a match": join the queue with your netplay code, then wait here. While waiting the page asks
// again every few seconds (which also pairs you with anyone who joined meanwhile) and opens the match
// as soon as there is one. The code is remembered on this device for next time.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { findMatch, leaveQueue } from "@/app/ladder/actions";
import { readCode, rememberCode } from "@/components/play/savedCode";
import { tryAction } from "@/components/play/tryAction";
import { useNow } from "@/components/play/useNow";
import { QUEUE_MINUTES, type LadderGame } from "@/lib/ladder";
import { useT } from "@/lib/i18n/client";

const POLL_MS = 8000;
// An example code only: the longer hints were cut off on a phone, and in English for everyone (round 1625).
const EXAMPLE: Record<LadderGame, string> = { melee: "ABCD#123", ultimate: "SW-1234-5678-9012", pplus: "ABCD#123" };
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

// When this wait began, kept for a reload of the page.
const START = "ladder-since";
const readStart = () => {
  try {
    return Number(sessionStorage.getItem(START)) || null;
  } catch {
    return null;
  }
};
const saveStart = (at: number | null) => {
  try {
    if (at) sessionStorage.setItem(START, String(at));
    else sessionStorage.removeItem(START);
  } catch {}
};

const noChange = () => () => {};

export default function FindMatch({ game, queuedCode, others }: { game: LadderGame; queuedCode: string | null; others: number }) {
  const router = useRouter();
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const findButton = useRef<HTMLButtonElement>(null);
  const looking = useRef<HTMLParagraphElement>(null);
  const code = useRef(queuedCode ?? "");
  const [waiting, setWaiting] = useState(queuedCode !== null);
  const [since, setSince] = useState<number | null>(null);
  const [found, setFound] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Its own wait: leaving also refreshes the page, and the Find button mustn't say "Looking…" meanwhile.
  const [leaving, startLeaving] = useTransition();
  // On a slow phone, pressing the button before the page's scripts arrive reloaded the page and lost the code (round 1625).
  const ready = useSyncExternalStore(noChange, () => true, () => false);
  const busy = useRef(false);
  const stopped = useRef(false); // "Stop looking" was pressed: a check already on its way mustn't put them back in the queue

  // The code box comes back filled in after a wait too (it came back empty, round 1625).
  useEffect(() => {
    if (!waiting && input.current && !input.current.value) input.current.value = code.current || readCode(game);
  }, [game, waiting]);

  // The form and the wait replace each other: the keyboard follows what was pressed.
  const wasWaiting = useRef(waiting);
  useEffect(() => {
    if (wasWaiting.current === waiting) return;
    wasWaiting.current = waiting;
    (waiting ? looking.current : findButton.current)?.focus({ preventScroll: true });
  }, [waiting]);

  async function ask(): Promise<void> {
    if (busy.current || stopped.current) return;
    busy.current = true;
    const res = await tryAction(() => findMatch(game, code.current), t("common.offline")).finally(() => {
      busy.current = false;
    });
    if ("matchId" in res && res.matchId) {
      saveStart(null);
      setFound(res.matchId);
      setWaiting(true);
      navigator.vibrate?.([200, 100, 200]);
      router.push(`/ladder/match/${res.matchId}`);
    } else if ("waiting" in res && res.waiting) {
      if (stopped.current) return;
      const from = readStart() ?? Date.now();
      saveStart(from);
      setError(null);
      setWaiting(true);
      setSince(from);
    } else if (waiting && res.error !== t("common.offline") && res.error !== t("common.tryAgain")) {
      if (!stopped.current) stop(res.error ?? null); // back to the form, and out of the queue: they could still be paired from it
    } else {
      // While waiting, a lost connection or a busy database passes: the next check tries again.
      setError(res.error ?? null);
    }
  }

  function stop(message: string | null) {
    stopped.current = true;
    startLeaving(async () => {
      const res = await tryAction(leaveQueue, t("common.offline"));
      if (res.error) {
        stopped.current = false; // still in the queue, so still looking
        setError(res.error);
        return;
      }
      saveStart(null);
      setWaiting(false);
      setSince(null);
      setError(message);
    });
  }

  useEffect(() => {
    if (!waiting || found) return;
    const timer = setInterval(() => {
      if (since && Date.now() - since > QUEUE_MINUTES * 60_000) {
        if (!stopped.current) stop(t("play.ladder.timedOut"));
        return;
      }
      void ask();
    }, POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, since, found]);

  if (found) {
    return (
      <div className="flex flex-wrap items-center gap-3" role="alert">
        <p className="cheer font-semibold">{t("alert.ladder.ready")}</p>
        <Link href={`/ladder/match/${found}`} className="btn btn-md btn-primary">{t("play.ladder.openMatch")}</Link>
      </div>
    );
  }

  if (waiting) {
    return (
      <div className="flex flex-col gap-2">
        <p ref={looking} tabIndex={-1} className="font-semibold outline-none">
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-success motion-safe:animate-pulse" aria-hidden />
          {t("play.ladder.lookingNow")}
          {since !== null && <Waited since={since} />}
        </p>
        <p className="text-meta text-muted">{t("play.ladder.keepOpen")}</p>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="button" disabled={leaving} className="btn btn-md btn-outline self-start" onClick={() => stop(null)}>
          {t("play.ladder.stop")}
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        stopped.current = false;
        saveStart(null);
        code.current = input.current?.value.trim() ?? "";
        rememberCode(game, code.current);
        start(ask);
      }}
    >
      <label htmlFor="ladder-code" className="text-sm font-semibold">{t(game === "melee" ? "play.connect.melee" : "play.ladder.yourCode")}</label>
      <div className="flex flex-wrap gap-2">
        <input
          id="ladder-code"
          ref={input}
          minLength={2}
          maxLength={40}
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={EXAMPLE[game]}
          className="field min-w-0 flex-1 basis-36 py-1.5"
        />
        <button ref={findButton} type="submit" disabled={pending || !ready} className="btn btn-md btn-primary">
          {pending ? t("play.ladder.looking") : t("play.ladder.find")}
        </button>
      </div>
      <p className="text-meta text-muted">
        {t("play.ladder.onlyOpp")}{" "}
        {others > 0 ? t("play.ladder.othersLooking", { n: others }) : t("play.ladder.nobodyLooking")}
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}

/** "3:05 / 30:00": how long it's been, and how long it goes on. Not read aloud: it changes every second. */
function Waited({ since }: { since: number }) {
  const now = useNow(since, 1000);
  return (
    <span aria-hidden="true" className="ml-2 inline-block font-mono text-sm font-normal whitespace-nowrap text-muted tabular-nums">
      {clock(Math.max(0, now - since))} / {QUEUE_MINUTES}:00
    </span>
  );
}
