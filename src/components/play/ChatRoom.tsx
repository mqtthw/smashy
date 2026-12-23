"use client";

import Icon from "@/components/ui/Icon";
import { useViewerLocale, useViewerTimeZone } from "@/lib/viewerTimeZone";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { sendChat } from "@/app/play/actions";
import { CHAT_MAX_LENGTH, chatContactInfoReason, type ChatRoom as Room } from "@/lib/guardrails";
import { liveRefresh } from "@/lib/liveRefresh";
import type { ChatMessage } from "@/lib/play";
import { subscribeAsUser } from "@/lib/supabase/realtime";
import LiveReportButton from "./LiveReportButton";
import PlayerName from "./PlayerName";
import PingToggle from "./PingToggle";
import { tryAction } from "./tryAction";
import Hint from "@/components/ui/Hint";
import { isPlayGame } from "@/lib/playGames";
import { useT } from "@/lib/i18n/client";
import { chatBodyParts, tagOfKey, tagSuggestions } from "@/lib/characterTags";
import { CHARACTERS } from "@/lib/characters";
import CharacterIcon from "@/components/CharacterIcon";

const time = (iso: string, timeZone: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));

/** Live chat for one room. New messages arrive instantly via Supabase Realtime. */
export default function ChatRoom({ room, initial: fresh, viewerId, pingOn = false }: { room: Room; initial: ChatMessage[] | null; viewerId: string; pingOn?: boolean }) {
  const game = isPlayGame(room) ? room : null;
  const [note, setNote] = useState<string | null>(null);
  const router = useRouter();
  const [arrived, setArrived] = useState<ChatMessage[]>([]);
  // The last list the server gave: a refresh that couldn't read the chat (null) leaves what's on screen.
  const [initial, setInitial] = useState(fresh ?? []);
  const [seenFresh, setSeenFresh] = useState(fresh);
  if (fresh !== seenFresh) {
    setSeenFresh(fresh);
    if (fresh) setInitial(fresh);
  }
  // What the server knew, plus what came in since (a refresh of the page brings messages a dropped connection missed).
  const messages = useMemo(() => {
    const known = new Set(initial.map((m) => m.id));
    return [...initial, ...arrived.filter((m) => !known.has(m.id))].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(-200);
  }, [initial, arrived]);
  const t = useT();
  const tz = useViewerTimeZone(); // times in the reader's own time zone and style
  const locale = useViewerLocale();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // An "@word" being typed at the end of the message: suggest @matchmaking and this game's characters.
  const typingTag = game ? text.match(/(?:^|\s)@([A-Za-z0-9]*)$/)?.[1] : undefined;
  const suggestions = typingTag !== undefined ? tagSuggestions(game, typingTag) : [];
  const pickTag = (tag: string) => {
    setText((cur) => cur.replace(/@[A-Za-z0-9]*$/, `@${tag} `));
    inputRef.current?.focus();
  };
  const stickToBottom = useRef(true);

  const [unseen, setUnseen] = useState(0); // came in while scrolled up

  const add = (m: ChatMessage) =>
    setArrived((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m].slice(-200)));

  // Read aloud a few seconds at a time (round 1625): one message is read out, several become "4 new messages".
  // Every line of a busy chat, with its time and "Report", used to be read the moment it came.
  const [spoken, setSpoken] = useState("");
  const toSay = useRef<ChatMessage[]>([]);
  const sayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  });
  useEffect(() => () => {
    if (sayTimer.current) clearTimeout(sayTimer.current);
    sayTimer.current = null; // the page can come back: a stale timer here kept it silent from then on
  }, []);
  const say = (m: ChatMessage) => {
    toSay.current.push(m);
    sayTimer.current ??= setTimeout(() => {
      const heard = toSay.current;
      toSay.current = [];
      sayTimer.current = null;
      setSpoken(heard.length === 1 ? `${heard[0].authorTag}: ${heard[0].body}` : tRef.current("play.chat.newCount", { n: heard.length }));
    }, 4000);
  };

  // Listen for new messages in this room.
  useEffect(() => {
    // Back after the connection dropped (a phone waking up): fetch what was said meanwhile, once the tab is on screen.
    const live = liveRefresh({ refresh: () => router.refresh(), catchUpAfterMs: Infinity });
    const stop = subscribeAsUser(
      (supabase) =>
        supabase
          .channel(`chat-${room}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: `room=eq.${room}` }, (payload) => {
            const m = payload.new as { id: string; room: Room; author_id: string; author_tag: string; body: string; created_at: string };
            const message: ChatMessage = { id: m.id, room: m.room, authorId: m.author_id, authorTag: m.author_tag, body: m.body, createdAt: m.created_at };
            add(message);
            if (m.author_id === viewerId) return;
            say(message);
            if (!stickToBottom.current) setUnseen((n) => n + 1);
          }),
      { onStatus: live.onStatus },
    );
    document.addEventListener("visibilitychange", live.onVisible);
    return () => {
      live.stop();
      document.removeEventListener("visibilitychange", live.onVisible);
      stop();
    };
  }, [room, viewerId, router]);

  // Keep scrolled to the newest message unless the reader scrolled up.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const toNewest = () => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    el.focus({ preventScroll: true }); // the button that was pressed goes away
  };

  const send = () => {
    if (pending || !text.trim()) return;
    const blocked = chatContactInfoReason(text);
    if (blocked) return setError(blocked);
    startTransition(async () => {
      const res = await tryAction(() => sendChat(room, text), t("common.offline"));
      if (!("message" in res)) return setError(res.error ?? t("play.err.sendFailed"));
      setError(null);
      setNote(
        res.ping === "sent"
          ? res.pingChars?.length ? t("playnow.ping.sentMain", { chars: res.pingChars.join(", ") }) : t("playnow.ping.sent")
          : res.ping === "cooldown" ? t("playnow.ping.cooldown") : null,
      );
      // Anything typed while it was sending stays (round 1625).
      setText((cur) => (cur.startsWith(text) ? cur.slice(text.length).trimStart() : cur));
      stickToBottom.current = true;
      if (res.message) add(res.message);
    });
    inputRef.current?.focus(); // ready for the next message
  };

  return (
    <div className="flex flex-col">
      {game && (
        <div className="flex items-center gap-2 px-4 pt-2">
          <PingToggle game={game} on={pingOn} />
          <Hint>{t("playnow.ping.hint")}</Hint>
        </div>
      )}
      <div className="relative">
      <div
        ref={listRef}
        // Focusable, so the arrow keys can scroll it.
        tabIndex={0}
        role="log"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          if (stickToBottom.current) setUnseen(0);
        }}
        className="flex h-[28vh] max-h-[20rem] min-h-40 flex-col gap-1 overflow-y-auto px-4 py-3"
        aria-live="off"
        aria-label={t("play.chat.messages")}
      >
        {messages.length === 0 && <p className="m-auto text-sm text-muted">{t(fresh ? "play.chat.quiet" : "common.offline")}</p>}
        {messages.map((m) => (
          <div key={m.id} className="group flex items-baseline gap-2 text-sm">
            <span className="shrink-0 text-xs text-muted">{time(m.createdAt, tz, locale)}</span>
            <p className="min-w-0 flex-1 break-words">
              <PlayerName id={m.authorId} tag={m.authorTag} game={game} mine={m.authorId === viewerId} />{" "}
              {chatBodyParts(game, m.body).map((part, i) =>
                "text" in part ? (
                  <span key={i}>{part.text}</span>
                ) : (
                  // A character tag: the character's stock icon and name, read aloud as the tag that was typed.
                  <span key={i} className="inline-flex items-baseline gap-0.5 font-semibold text-brand" title={part.tag}>
                    {game && <span className="self-center"><CharacterIcon game={game} character={part.character} size={16} /></span>}
                    {part.name}
                  </span>
                ),
              )}
            </p>
            {m.authorId !== viewerId && (
              <span className="shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                <LiveReportButton kind="chat" targetId={m.id} />
              </span>
            )}
          </div>
        ))}
      </div>
      {unseen > 0 && (
        <div className="rise pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
          <button type="button" onClick={toNewest} className="btn btn-sm btn-primary pointer-events-auto">
            {t("play.chat.newCount", { n: unseen })} <Icon name="arrowDown" />
          </button>
        </div>
      )}
      </div>
      <p role="status" className="sr-only">{spoken}</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="relative flex flex-col gap-1 border-t border-line px-4 py-3"
      >
        {suggestions.length > 0 && (
          // Over the foot of the chat, so the box being typed in doesn't jump down (round 1625).
          <div className="absolute inset-x-0 bottom-full z-[1] flex gap-1.5 overflow-x-auto border-t border-line bg-background px-4 py-2 [scrollbar-width:none]" role="group" aria-label={t("playnow.ping.suggest")}>
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => pickTag(s)} className="chip flex shrink-0 items-center gap-1 text-xs">
                {game && s !== "matchmaking" && (() => {
                  const c = CHARACTERS[game].find((x) => tagOfKey(x.key) === s.toLowerCase());
                  return c ? <CharacterIcon game={game} character={c.key} size={14} /> : null;
                })()}
                @{s}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            maxLength={CHAT_MAX_LENGTH}
            placeholder={t("play.chat.placeholder")}
            aria-label={t("play.chat.label")}
            className="min-w-0 flex-1 field text-sm"
          />
          <button disabled={pending || !text.trim()} className="btn btn-md btn-primary">
            {t("play.chat.send")}
          </button>
        </div>
        <p role="status" className="text-xs text-muted">
          {error ? <span className="text-danger">{error}</span> : note ?? t("play.chat.note")}
        </p>
      </form>
    </div>
  );
}
