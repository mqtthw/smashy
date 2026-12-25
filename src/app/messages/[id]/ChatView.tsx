"use client";

import { useViewerLocale, useViewerTimeZone } from "@/lib/viewerTimeZone";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MessageActions from "./MessageActions";
import { tryAction } from "@/lib/actionTry";
import { catchUpFrom, findArrived, laterOf, mergeCaughtUp, mergeMessage, readDraft, saveDraft, unsentText, withoutSent, type ShownMessage } from "@/lib/chatOutbox";
import type { ChatMessage, Person } from "@/lib/messages";
import { shrinkImage } from "@/lib/shrinkImage";
import { createClient } from "@/lib/supabase/client";
import { subscribeAsUser } from "@/lib/supabase/realtime";
import { loadMessage, loadNewerMessages, loadOlderMessages, markRead, reactToMessage, sendMessage, unsendMessage } from "../actions";
import EmptyNote from "@/components/social/EmptyNote";
import Avatar from "@/components/ui/Avatar";
import type { RealtimeChannel } from "@supabase/supabase-js";
import Icon from "@/components/ui/Icon";
import { useT } from "@/lib/i18n/client";
import NewTab from "@/components/ui/NewTab";
import { OFFICIAL_HANDLE } from "@/lib/officialHost";
import { linkParts } from "@/lib/linkParts";

const MAX = 1000;
const PHOTO_TALLEST = 320; // px on screen
type Outgoing = { text: string; photo: { file: Blob; preview: string; width: number; height: number } | null; reply: ChatMessage | null };
// In the reader's own time zone.
const time = (iso: string, timeZone: string, locale = "en-US") => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));
const day = (iso: string, timeZone: string, locale = "en-US") => new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric", timeZone }).format(new Date(iso));

/** The messages of one chat, live, with a box to write (text and/or one photo). */
export default function ChatView({
  conversationId,
  viewerId,
  initial,
  people,
  isGroup,
  canSend: canSendAtFirst,
  photosAllowed = true,
  cantSendReason,
  waitingOnThem = false,
  isRequest = false,
  blockedIds = [],
  otherReadAt: otherReadAtFirst = null,
  hasOlder: hasOlderFirst = false,
  myLastReadAt = null,
}: {
  conversationId: string;
  viewerId: string;
  initial: ChatMessage[];
  people: Person[]; // everyone else (for names in groups)
  isGroup: boolean;
  canSend: boolean;
  photosAllowed?: boolean; // false: no photo button (a chat with anyone under 18 in it, round 722)
  cantSendReason: string | null;
  waitingOnThem?: boolean; // a request they haven't accepted: one message, then wait
  isRequest?: boolean; // a request to you that you haven't accepted: reading it stays private
  blockedIds?: string[]; // in groups: people you blocked (their messages are hidden from you)
  otherReadAt?: string | null; // direct chats: when they last read it (for "Seen")
  hasOlder?: boolean;
  myLastReadAt?: string | null; // when you last read it, before opening now
}) {
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const t = useT();
  const tz = useViewerTimeZone();
  const locale = useViewerLocale();
  const composer = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null); // the reaction you just added, for its small bump
  // The "New messages" line goes above the first unread message from someone else (fixed on open).
  const [firstUnreadId] = useState(() =>
    myLastReadAt ? initial.find((m) => m.senderId !== viewerId && Date.parse(m.createdAt) > Date.parse(myLastReadAt))?.id ?? null : null,
  );
  // Smashy's own account (@smashyhq): its links are clickable (the welcome message's Discord invite, round 705).
  const isOfficial = (id: string | null) => !!id && people.find((p) => p.id === id)?.handle === OFFICIAL_HANDLE;
  const avatarOf = (id: string | null) => people.find((p) => p.id === id)?.avatarUrl ?? null;
  const [otherReadAt, setOtherReadAt] = useState(otherReadAtFirst);
  const [hasOlder, setHasOlder] = useState(hasOlderFirst);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [typing, setTyping] = useState<Record<string, number>>({}); // who's typing -> until when
  const signals = useRef<RealtimeChannel | null>(null);
  const lastTypingSent = useRef(0);
  // A request allows one message until they accept. Worked out from the page each time (round 1625): kept in state,
  // the box to write in stayed away after you accepted someone's request, until you reloaded.
  const [requestUsed, setRequestUsed] = useState(false);
  const canSend = canSendAtFirst && !(waitingOnThem && requestUsed);
  const [messages, setMessages] = useState<ShownMessage[]>(initial);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<Outgoing["photo"]>(null);
  const [error, setError] = useState<string | null>(null);
  const [below, setBelow] = useState(false); // something new arrived under what you're reading
  const here = useRef(true); // false once you have left this chat
  const outgoing = useRef(new Map<string, Outgoing>()); // what each unsent bubble holds, for "Try again"
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const blocked = new Set(blockedIds);
  // Photo links expire after an hour: if one fails to load, get a fresh link (once per message).
  const refetched = useRef(new Set<string>());
  const refreshPhoto = (id: string) => {
    if (refetched.current.has(id)) return;
    refetched.current.add(id);
    void loadMessage(id).then((m) => m && upsert(m, { newPhotoLink: true }), () => {});
  };
  const nameOf = (id: string | null) => (id === viewerId ? t("play.msg.youName") : people.find((p) => p.id === id)?.tag ?? t("play.msg.formerMember"));

  const upsert = useCallback((m: ChatMessage, how: { localKey?: string; fresh?: boolean; newPhotoLink?: boolean } = {}) => setMessages((cur) => mergeMessage(cur, m, viewerId, how)), [viewerId]);

  const read = useCallback(() => {
    // Looking at a message request doesn't mark it read or tell the sender ("They won't know you've seen this").
    if (isRequest) return;
    void markRead(conversationId).then(() => {
      window.dispatchEvent(new Event("smashy:messages-read"));
      // Tell the others in the chat (for "Seen"). Signals carry no message content.
      void signals.current?.send({ type: "broadcast", event: "signal", payload: { kind: "read", userId: viewerId, at: new Date().toISOString() } });
    }, () => {}); // offline: the next message or visit marks it
  }, [conversationId, viewerId, isRequest]);

  // Typing and "seen" signals: a live channel just for this chat, never stored.
  useEffect(() => {
    const supabase = createClient();
    let channel: RealtimeChannel | null = null;
    let stopped = false;
    void (async () => {
      const { data } = await supabase.auth.getSession(); // private channels need the login first
      if (stopped) return;
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      if (stopped) return; // left the chat while signing the channel in (round 624)
      channel = supabase
      .channel(`chat-signals:${conversationId}`, { config: { broadcast: { self: false }, private: true } }) // only chat members (database rule)
      .on("broadcast", { event: "signal" }, ({ payload }) => {
        const p = payload as { kind: string; userId: string; at?: string; messageId?: string };
        if (p.userId === viewerId) return;
        if (p.kind === "typing") setTyping((cur) => ({ ...cur, [p.userId]: Date.now() + 4000 }));
        if (p.kind === "read" && p.at) setOtherReadAt(p.at);
        if (p.kind === "sent") setTyping((cur) => ({ ...cur, [p.userId]: 0 }));
        // Someone reacted (or took a reaction back): re-read that message for fresh counts.
        if (p.kind === "reaction" && typeof p.messageId === "string") {
          const id = p.messageId;
          void loadMessage(id)
            .then((m) => {
              if (m) setMessages((cur) => (cur.some((x) => x.id === id) ? mergeMessage(cur, m, viewerId) : cur));
            })
            .catch(() => {}); // not read this time (no connection): the counts catch up with the next reaction or reload
        }
      })
      .subscribe();
      signals.current = channel;
    })();
    const tick = setInterval(() => setTyping((cur) => (Object.values(cur).some((t) => t && t < Date.now()) ? Object.fromEntries(Object.entries(cur).filter(([, t]) => t > Date.now())) : cur)), 1500);
    return () => {
      clearInterval(tick);
      stopped = true;
      signals.current = null;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [conversationId, viewerId]);

  const seenAt = laterOf(otherReadAt, otherReadAtFirst); // the page's own copy can be newer
  const lastMineId = isGroup ? null : [...messages].reverse().find((m) => m.senderId === viewerId && !m.deleted && !m.local)?.id ?? null;
  const typingNow = Object.entries(typing).filter(([, until]) => until > 0).map(([id]) => nameOf(id)); // expired ones are dropped by the tick
  const sayTyping = () => {
    if (Date.now() - lastTypingSent.current < 2500) return;
    lastTypingSent.current = Date.now();
    void signals.current?.send({ type: "broadcast", event: "signal", payload: { kind: "typing", userId: viewerId } });
  };

  const loadOlder = async () => {
    const first = messages[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await loadOlderMessages(conversationId, first.createdAt);
      setMessages((cur) => [...res.messages.filter((m) => !cur.some((c) => c.id === m.id)), ...cur]);
      setHasOlder(res.hasOlder);
      setError(null);
    } catch {
      setError(t("play.msg.loadError"));
    } finally {
      setLoadingOlder(false); // never stuck on "Loading..." (round 624)
    }
  };

  // In a ref, so being accepted doesn't drop and reopen the live feed below just as they start writing.
  const waiting = useRef(waitingOnThem);
  useEffect(() => {
    waiting.current = waitingOnThem;
  }, [waitingOnThem]);

  // What's on screen now, for the catch-up and "Try again" below.
  const shown = useRef<ShownMessage[]>(initial);
  useEffect(() => {
    shown.current = messages;
  }, [messages]);
  const catchUp = useRef(() => {});
  const unreadWhileHidden = useRef(false); // something arrived while this tab was in the background

  // Opening the chat marks it read; new messages arrive live (and are marked read while you're here).
  useEffect(() => {
    read();
    return subscribeAsUser((client) =>
      client
        .channel(`conversation-${conversationId}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, async (payload) => {
          const row = payload.new as { id: string; sender_id: string | null; body: string; image_path: string | null; created_at: string };
          const r2 = row as typeof row & { reply_to_id?: string | null };
          // Photos are private: fetch the message again to get a link, or to show what it replies to. Text shows right away.
          const m = row.image_path || r2.reply_to_id ? await loadMessage(row.id).catch(() => null) : null;
          if (m) upsert(m, { fresh: true });
          // Couldn't be fetched: its words at least. The next catch-up brings the rest.
          else if (row.body) upsert({ id: row.id, senderId: row.sender_id, body: row.body, image: null, deleted: false, createdAt: row.created_at, replyTo: null, reactions: [] }, { fresh: true });
          else return;
          if (row.sender_id === viewerId) return;
          if (!stick.current) setBelow(true);
          if (waiting.current) router.refresh(); // they wrote back, so they accepted: bring the box back
          if (document.visibilityState === "visible") read();
          else unreadWhileHidden.current = true;
        })
        // Reactions arrive over the chat's private signal channel (above), not the database's live
        // feed: that feed can't keep "reaction removed" events to the chat's members.
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (payload) => {
          const row = payload.new as { id: string; deleted_at: string | null };
          if (row.deleted_at) setMessages((cur) => cur.map((x) => (x.id === row.id ? { ...x, body: "", image: null, deleted: true } : x)));
        }),
      // The live feed doesn't repeat what it missed while it was starting or away.
      { onStatus: (up) => up && catchUp.current() },
    );
  }, [conversationId, viewerId, upsert, read, router]);

  /** The recent part of the chat again, and everything after it. */
  const loadRecent = useCallback(async () => {
    const rows: ChatMessage[] = [];
    let after = catchUpFrom(shown.current);
    for (;;) {
      const page = await loadNewerMessages(conversationId, after);
      rows.push(...page.messages);
      if (!page.hasMore) return { rows, otherReadAt: page.otherReadAt };
      after = page.messages[page.messages.length - 1].createdAt;
    }
  }, [conversationId]);

  // Catch up on what happened while the chat wasn't live: on open (the screen may be a kept copy), when the app or
  // tab comes back to the front, or the connection returns (round 624), and each time the live feed above joins.
  useEffect(() => {
    let busy = false;
    let again = false;
    let stopped = false;
    const run = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      if (busy) {
        again = true; // the one under way may have read the chat too early
        return;
      }
      busy = true;
      const before = shown.current;
      try {
        const { rows, otherReadAt: readAt } = await loadRecent();
        const news = rows.filter((m) => !shown.current.some((x) => x.id === m.id));
        setMessages((cur) => mergeCaughtUp(cur, rows, viewerId, before));
        setOtherReadAt((cur) => laterOf(cur, readAt));
        // Words kept from last time that turn out to have arrived leave the box.
        const mine = news.filter((m) => m.senderId === viewerId);
        if (mine.length) setText((cur) => mine.reduce((words, m) => withoutSent(words, m.body), cur));
        if (!stopped && news.some((m) => m.senderId !== viewerId)) read();
      } catch {
        // offline: the next return to the front tries again
      } finally {
        busy = false;
        if (again) {
          again = false;
          void run();
        }
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && unreadWhileHidden.current) {
        unreadWhileHidden.current = false;
        read();
      }
      void run();
    };
    catchUp.current = () => void run();
    void run();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", run);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", run);
    };
  }, [viewerId, loadRecent, read]);

  // The list is laid out from the bottom up (flex-col-reverse), so the browser itself opens it on the newest message
  // and keeps it there when a photo loads, the box grows or the keyboard opens, and holds your place when older ones
  // load above (round 1625; it used to be drawn at the top and then jump). While you're reading further up, a new
  // message at the bottom would push the page along: this takes its height back out.
  const seen = useRef({ first: "", last: "", count: 0, height: 0 });
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const end = messages.at(-1);
    const last = end ? end.key ?? end.id : "";
    const first = messages[0]?.id ?? "";
    const was = seen.current;
    if (stick.current) el.scrollTop = 0;
    // A missed one can also land just above the last (older ones loading at the top change the first instead).
    else if (last !== was.last || (first === was.first && messages.length !== was.count)) el.scrollTop -= el.scrollHeight - was.height;
    seen.current = { first, last, count: messages.length, height: el.scrollHeight };
  }, [messages]);
  const toNewest = () => {
    stick.current = true;
    setBelow(false);
    if (list.current) list.current.scrollTop = 0;
  };

  // The message box grows with what you type (up to about 6 lines).
  useEffect(() => {
    const ta = composer.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight + ta.offsetHeight - ta.clientHeight, 160)}px`;
  }, [text, canSend]);

  // What you were typing (and anything not sent yet) is still in the box when you come back to this chat
  // (round 1625). Kept in this browser tab only.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return; // once per visit, not each time the page's data refreshes
    const timer = setTimeout(() => {
      // Less anything that did arrive just as the page was closed or reloaded.
      const kept = initial.slice(-5).reduce((words, m) => (m.senderId === viewerId ? withoutSent(words, m.body) : words), readDraft(viewerId, conversationId));
      restored.current = true;
      if (kept) setText((cur) => cur || kept.slice(0, MAX));
    }, 0);
    return () => clearTimeout(timer);
  }, [viewerId, conversationId, initial]);
  useEffect(() => {
    if (restored.current) saveDraft(viewerId, conversationId, unsentText(messages, text));
  }, [viewerId, conversationId, messages, text]);
  useEffect(() => {
    // Photo previews aren't revoked here: the page is kept when you leave, and its bubbles still use them.
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  // Phones draw the keyboard over the page instead of shrinking it: while it's open, the chat ends at its top edge,
  // so the name above and the newest messages stay in view while you type (round 1625). Not while zoomed in.
  useEffect(() => {
    const vv = window.visualViewport;
    const frame = root.current?.parentElement;
    if (!vv || !frame) return;
    const fit = () => {
      const typingHere = document.activeElement === composer.current;
      const open = typingHere && vv.scale < 1.05 && window.innerHeight - vv.height > 120;
      if (!open) {
        frame.style.height = "";
        return;
      }
      frame.style.height = `${Math.round(vv.height - (frame.getBoundingClientRect().top + window.scrollY))}px`;
      window.scrollTo(0, 0);
    };
    vv.addEventListener("resize", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      frame.style.height = "";
    };
  }, []);

  const pickPhoto = async (file: File | undefined) => {
    if (!file || !photosAllowed) return; // also stops a pasted photo in a chat that takes none
    try {
      const small = await shrinkImage(file);
      const preview = URL.createObjectURL(small);
      const img = new Image();
      img.src = preview;
      await img.decode(); // its size, so the bubble has the right shape at once
      setPhoto({ file: small, preview, width: img.naturalWidth, height: img.naturalHeight });
      setError(null);
      composer.current?.focus();
    } catch {
      setError(t("play.msg.photoError"));
    }
    if (fileInput.current) fileInput.current.value = "";
  };

  const react = (m: ChatMessage, emoji: string) => {
    const had = m.reactions.find((r) => r.emoji === emoji)?.mine ?? false;
    const before = m.reactions; // put back if saving fails (round 624)
    const undo = () => setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, reactions: before } : x)));
    setMessages((cur) =>
      cur.map((x) => {
        if (x.id !== m.id) return x;
        const list = x.reactions.map((r) => (r.emoji === emoji ? { ...r, count: r.count + (had ? -1 : 1), mine: !had } : r));
        if (!had && !list.some((r) => r.emoji === emoji)) list.push({ emoji, count: 1, mine: true });
        return { ...x, reactions: list.filter((r) => r.count > 0) };
      }),
    );
    setPicked(had ? null : `${m.id}:${emoji}`);
    void reactToMessage(m.id, emoji, !had).then((res) => {
      if (res.error) {
        undo();
        return setError(res.error);
      }
      // Tell the others in the chat to refresh this message's reactions (no content is sent).
      void signals.current?.send({ type: "broadcast", event: "signal", payload: { kind: "reaction", userId: viewerId, messageId: m.id } });
    }, () => {
      undo();
      setError(t("play.msg.loadError"));
    });
  };

  /** Sends what an unsent bubble holds. If it doesn't go through, the bubble says so and offers to try again. */
  const deliver = async (key: string, again = false) => {
    const out = outgoing.current.get(key);
    if (!out) return;
    const fd = new FormData();
    fd.append("body", out.text);
    if (out.reply) fd.append("reply_to", out.reply.id);
    if (out.photo) fd.append("photo", new File([out.photo.file], "photo.jpg", { type: "image/jpeg" }));
    let saved: ChatMessage | undefined;
    let savedId: string | undefined;
    let failed: string | null;
    try {
      failed = await tryAction(async () => {
        if (again) {
          // The first try may have arrived with only its answer lost: look before sending it twice.
          const { rows } = await loadRecent();
          if (!shown.current.some((x) => x.local && x.key === key)) return; // it turned up while looking
          saved = findArrived(rows, shown.current, viewerId, { text: out.text, photo: !!out.photo });
          if (saved) return;
        }
        const res = await sendMessage(conversationId, fd);
        saved = res.message;
        savedId = res.id;
        return res;
      }, t("play.msg.loadError"));
    } catch (e) {
      // Smashy was updated since this page was loaded, and only a reload can send now. The words are already kept for
      // the box (above); a photo waiting to go out would be lost, so then the bubble stays.
      if (e instanceof Error && e.name === "UnrecognizedActionError" && here.current && ![...outgoing.current.values()].some((o) => o.photo)) {
        window.location.reload();
        return;
      }
      failed = t("play.msg.loadError"); // signed out: the page is already on its way to signing in, and the words are kept
    }
    if (failed) {
      setMessages((cur) => cur.map((x) => (x.local && x.key === key ? { ...x, local: "failed", error: failed } : x)));
      return;
    }
    outgoing.current.delete(key);
    // Sent after you had left: it no longer needs keeping for next time. The page may only be hidden, so its bubble
    // is settled below all the same (it would still say "Sending…" when you came back).
    if (!here.current) saveDraft(viewerId, conversationId, withoutSent(readDraft(viewerId, conversationId), out.text));
    if (saved) upsert(saved, { localKey: key });
    else setMessages((cur) => cur.map((x) => (x.key === key ? { ...x, id: savedId ?? x.id, local: undefined } : x)));
    void signals.current?.send({ type: "broadcast", event: "signal", payload: { kind: "sent", userId: viewerId } });
    if (waitingOnThem) setRequestUsed(true); // that was the one message a request allows
  };

  /** The message shows at once and the box is free for the next one (round 1625). */
  const send = () => {
    const key = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const out: Outgoing = { text: text.trim(), photo, reply: replyTo };
    outgoing.current.set(key, out);
    stick.current = true;
    setBelow(false);
    setMessages((cur) => [...cur, {
      id: key, key, local: "sending", fresh: true, senderId: viewerId, body: out.text, deleted: false, createdAt: new Date().toISOString(), reactions: [],
      image: out.photo && { url: out.photo.preview, width: out.photo.width, height: out.photo.height },
      replyTo: out.reply && { id: out.reply.id, senderId: out.reply.senderId, snippet: out.reply.body.slice(0, 120) || (out.reply.image ? t("play.msg.photo") : "") },
    }]);
    setText("");
    setPhoto(null);
    setReplyTo(null);
    setError(null);
    void deliver(key);
  };
  const retry = (key: string) => {
    stick.current = true;
    setBelow(false);
    // To the end: it goes out now, after anything that arrived since it failed.
    setMessages((cur) => [
      ...cur.filter((x) => x.key !== key),
      ...cur.filter((x) => x.key === key).map((x): ShownMessage => ({ ...x, local: "sending", error: undefined, createdAt: new Date().toISOString() })),
    ]);
    void deliver(key, true);
  };
  const discard = (key: string) => {
    outgoing.current.delete(key);
    setMessages((cur) => cur.filter((x) => !(x.local && x.key === key)));
    composer.current?.focus();
  };
  // Only one message can go to someone who hasn't accepted yet, so the next one waits for the first one's answer.
  const holdSend = waitingOnThem && messages.some((m) => m.local);

  const unsend = (m: ShownMessage) => {
    if (!window.confirm(t("play.msg.unsendConfirm"))) return;
    list.current?.focus({ preventScroll: true }); // its buttons go away with it
    setMessages((cur) => cur.map((x) => (x.id === m.id ? { ...x, body: "", image: null, deleted: true } : x)));
    // Didn't go through: show the message again (round 624).
    const restore = () => {
      setMessages((cur) => cur.map((x) => (x.id === m.id ? m : x)));
      setError(t("play.msg.unsendError"));
    };
    void unsendMessage(m.id).then((r) => !r.ok && restore(), restore);
  };

  return (
    <div ref={root} className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={list}
        onScroll={(e) => {
          stick.current = Math.abs(e.currentTarget.scrollTop) < 80; // 0 is the bottom in an upside-down list
          if (stick.current) setBelow(false);
        }}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain [overflow-anchor:none]"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-busy={loadingOlder}
        aria-label={t("play.msg.title")}
        tabIndex={0}
      >
        <div className="flex min-h-full shrink-0 flex-col px-4 pb-1 pt-3">
        {hasOlder && (
          <button type="button" onClick={loadOlder} disabled={loadingOlder} className="btn btn-sm btn-ghost self-center">
            {loadingOlder ? t("play.msg.loading") : t("play.msg.loadEarlier")}
          </button>
        )}
        {messages.length === 0 && <div className="m-auto"><EmptyNote icon="chat">{t("play.msg.sayHi")}</EmptyNote></div>}
        {messages.map((m, i) => {
          const mine = m.senderId === viewerId;
          const prev = messages[i - 1];
          const newDay = !prev || day(prev.createdAt, tz) !== day(m.createdAt, tz);
          const next = messages[i + 1];
          // One person's messages in a row stand close together; only the last of them has the cut corner.
          const first = newDay || prev?.senderId !== m.senderId || m.id === firstUnreadId;
          const last = !next || next.senderId !== m.senderId || next.id === firstUnreadId || day(next.createdAt, tz) !== day(m.createdAt, tz);
          const showName = isGroup && !mine && (newDay || prev?.senderId !== m.senderId);
          return (
            <div key={m.key ?? m.id} className={`chat-line ${m.fresh ? "rise" : ""}`} data-first={first || undefined}>
              {newDay && <p className="chat-day"><span>{day(m.createdAt, tz, locale)}</span></p>}
              {m.id === firstUnreadId && (
                <p className="chat-day chat-new" role="separator"><span>{t("play.msg.newMessages")}</span></p>
              )}
              {showName && <p className="mb-0.5 ml-9 text-meta font-semibold text-muted">{nameOf(m.senderId)}</p>}
              {/* The time and the buttons sit under the bubble (round 1625): beside it, on a phone, they took more room than the words. */}
              <div className="group flex flex-col">
              <div className={`chat-row ${mine ? "chat-mine" : ""}`}>
                {isGroup && !mine && (
                  <span className="w-7 shrink-0">{showName && <Avatar name={nameOf(m.senderId)} src={avatarOf(m.senderId)} size="sm" className="h-7 w-7" />}</span>
                )}
                <div className={`bubble ${m.deleted ? "bubble-gone" : ""} ${m.local === "sending" ? "opacity-70" : ""}`} data-last={last || undefined}>
                  {m.deleted ? (
                    t("play.msg.unsent")
                  ) : !mine && m.senderId && blocked.has(m.senderId) ? (
                    <span className="block px-3 py-2 italic text-muted">{t("play.msg.hiddenBlocked")}</span>
                  ) : (
                    <>
                      {m.replyTo && (
                        <span className="bubble-quote">
                          <b>{nameOf(m.replyTo.senderId)}</b>: {m.replyTo.snippet}
                        </span>
                      )}
                      {m.image && (
                        <a href={m.image.url} target="_blank" rel="noopener noreferrer" className="block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.image.url}
                            alt={t("play.msg.photo")}
                            width={m.image.width}
                            height={m.image.height}
                            onError={() => !m.local && refreshPhoto(m.id)}
                            // Its room is there before the photo is, so the chat doesn't jump (1 x 1 = an old photo with no size saved).
                            style={m.image.width > 1 ? { width: Math.round(Math.min(m.image.width, (PHOTO_TALLEST * m.image.width) / m.image.height)), aspectRatio: `${m.image.width} / ${m.image.height}` } : undefined}
                            className="h-auto max-h-80 max-w-full object-cover"
                          />
                        <NewTab /></a>
                      )}
                      {m.body && (
                        <p className="whitespace-pre-wrap break-words px-3 py-2">
                          {isOfficial(m.senderId)
                            ? linkParts(m.body).map((part, i) => part.href ? <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className="underline">{part.text}<NewTab /></a> : part.text)
                            : m.body}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
              {m.reactions.length > 0 && !m.deleted && (
                <div className={`mt-0.5 flex flex-wrap gap-1 ${mine ? "justify-end" : isGroup ? "ml-9" : ""}`}>
                  {m.reactions.map((r) => (
                    <button
                      key={r.emoji}
                      type="button"
                      onClick={() => canSend && react(m, r.emoji)}
                      aria-disabled={!canSend}
                      aria-pressed={r.mine}
                      aria-label={t(r.mine ? "play.msg.reactionCountMine" : "play.msg.reactionCount", { emoji: r.emoji, n: r.count })}
                      className={`reaction ${picked === `${m.id}:${r.emoji}` ? "hit-pop" : ""}`}
                    >
                      {r.emoji} {r.count}
                    </button>
                  ))}
                </div>
              )}
              {m.local === "failed" ? (
                <p role="alert" className="flex flex-wrap items-center justify-end gap-x-3 text-right text-meta text-danger">
                  <span>{t("play.msg.notSent")} {m.error}</span>
                  <button type="button" onClick={() => retry(m.key!)} className="min-h-8 font-bold underline pointer-coarse:min-h-10">{t("ui.error.retry")}</button>
                  <button type="button" onClick={() => discard(m.key!)} className="min-h-8 underline pointer-coarse:min-h-10">{t("play.msg.delete")}</button>
                </p>
              ) : (
                <div className={`chat-side relative flex-wrap ${mine ? "justify-end" : isGroup ? "ml-9" : ""}`}>
                  <span className={mine ? "order-last" : ""}>
                    {m.local ? (m.image ? t("play.msg.checking") : t("play.msg.sending")) : time(m.createdAt, tz, locale)}
                    {m.id === lastMineId && seenAt && Date.parse(seenAt) >= Date.parse(m.createdAt) && <> · {t("play.msg.seen")}</>}
                  </span>
                  {!m.deleted && !m.local && (
                    <MessageActions
                      messageId={m.id}
                      mine={mine}
                      canSend={canSend}
                      onReply={() => {
                        setReplyTo(m);
                        composer.current?.focus();
                      }}
                      onReact={(emoji) => react(m, emoji)}
                      onUnsend={() => unsend(m)}
                    />
                  )}
                </div>
              )}
              </div>
            </div>
          );
        })}
        </div>
      </div>

      {/* Always there, so "typing…" coming and going doesn't push the messages up and down (round 1625). */}
      <p className="relative h-5 truncate px-4 text-meta text-muted" aria-live="polite">
        {typingNow.length === 0 ? "" : typingNow.length === 1 ? t("play.msg.typingOne", { name: typingNow[0] }) : t("play.msg.typingMany", { n: typingNow.length })}
      </p>
      <div className="chat-box relative">
        {below && (
          <button type="button" onClick={toNewest} className="menu-pop-up btn btn-sm btn-inverse absolute bottom-full left-1/2 z-10 mb-3 -translate-x-1/2 shadow-lg">
            {t("play.msg.newMessages")} <Icon name="arrowDown" />
          </button>
        )}
        {canSend ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!holdSend && (text.trim() || photo)) send();
            }}
            className="flex flex-col gap-2"
          >
            {replyTo && (
              <div className="chat-replying">
                <span className="min-w-0 flex-1 truncate">
                  {t("play.msg.replyingTo")} <b>{nameOf(replyTo.senderId)}</b>: {replyTo.body || (replyTo.image ? t("play.msg.photo") : "")}
                </span>
                <button type="button" onClick={() => { setReplyTo(null); composer.current?.focus(); }} aria-label={t("play.msg.cancelReply")} className="-my-1.5 -mr-2 flex h-10 w-10 shrink-0 items-center justify-center text-muted"><Icon name="close" /></button>
              </div>
            )}
            {photo && (
              <div className="relative h-24 w-24 overflow-hidden rounded-[4px] bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.preview} alt={t("play.msg.photoToSend")} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setPhoto(null);
                    composer.current?.focus();
                  }}
                  aria-label={t("play.msg.removePhoto")}
                  className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-bl-[4px] bg-black/75 text-white"
                >
                  <Icon name="close" />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => void pickPhoto(e.target.files?.[0])} />
              {photosAllowed && (
                <button type="button" onClick={() => fileInput.current?.click()} className="btn btn-md btn-ghost px-2.5 text-xl" aria-label={t("play.msg.addPhoto")} title={t("play.msg.addPhoto")}>
                  <Icon name="image" />
                </button>
              )}
              <textarea
                value={text}
                onChange={(e) => {
                  setText(e.target.value.slice(0, MAX));
                  if (e.target.value) sayTyping();
                }}
                enterKeyHint="send"
                onKeyDown={(e) => {
                  if (e.key === "Escape" && replyTo) setReplyTo(null);
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                onPaste={(e) => {
                  const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith("image/"));
                  if (f) {
                    e.preventDefault();
                    void pickPhoto(f);
                  }
                }}
                rows={1}
                ref={composer}
                placeholder={t("play.msg.placeholder")}
                aria-label={t("play.msg.placeholder")}
                className="field max-h-40 min-h-10 min-w-0 flex-1 resize-none"
              />
              {/* Pressing it leaves the cursor in the box, so a phone's keyboard stays open for the next message. */}
              <button onMouseDown={(e) => e.preventDefault()} disabled={holdSend || (!text.trim() && !photo)} className="btn btn-md btn-primary shrink-0">
                {t("play.msg.send")}
              </button>
            </div>
            {text.length > MAX - 200 && <p className={`text-right text-meta ${text.length >= MAX ? "text-danger" : "text-muted"}`}>{text.length} / {MAX}</p>}
          </form>
        ) : (
          <p className="text-center text-sm text-muted">
            {waitingOnThem ? t("play.msg.requestSent") : cantSendReason ?? t("play.msg.cantSend")}{" "}
            <Link href="/messages" className="link">{t("play.msg.back")}</Link>
          </p>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      </div>
    </div>
  );
}
