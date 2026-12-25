"use client";

import GameOptions from "@/components/GameOptions";

import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import { AddPhotoButton, DraftImages, MAX_IMAGES, useAddImages, type DraftImage } from "./ImagePicker";
import { AddVideoButton, DraftVideosView, videoBusy, type DraftVideo } from "./VideoPicker";
import { MAX_POST_VIDEOS } from "@/lib/postMedia";
import { firstClipLinkIn } from "@/lib/reelLinks";

/** What the post form sends: the finished photos and videos, in the order they were added. */
const mediaField = (images: DraftImage[], videos: DraftVideo[]) =>
  JSON.stringify(
    [
      ...images.filter((i) => i.status === "ready" && i.id).map((i) => ({ at: i.at, m: { kind: "image", id: i.id, alt: i.alt } })),
      ...videos.filter((v) => v.status === "ready" && v.id).map((v) => ({ at: v.at, m: { kind: "video", id: v.id } })),
    ]
      .sort((a, b) => a.at - b.at)
      .map((x) => x.m),
  );
import { createPost, createTemplatePost, suggestHandles, type ComposeState } from "@/app/feed-actions";
import { answerOffline } from "@/lib/answerOffline";
import { askForReviewAfterWin } from "@/lib/appReview";
import { hitSpark } from "@/lib/hitSpark";
import { showToast } from "@/components/ui/Toaster";
import Avatar from "@/components/ui/Avatar";
import { keepValuesOnSubmit } from "@/lib/forms";
import { formatEventDate } from "@/lib/format";
import { CHARACTERS, characterName } from "@/lib/characters";
import { GAMES } from "@/lib/games";
import { characterFromText } from "@/lib/hashtags";
import { POLL_LENGTHS, POLL_MAX_OPTION, POST_MAX_LENGTH, type FeedGame } from "@/lib/postConstants";
import type { HistoryEntry } from "@/lib/startgg";
import Icon from "@/components/ui/Icon";
import { useLang, useT } from "@/lib/i18n/client";
import type { Lang, MessageKey } from "@/lib/i18n/base";
import { ordinalFor } from "@/lib/i18n/ordinal";

type Translate = ReturnType<typeof useT>;

type Template = { kind: "placed" | "signed_up"; entry: HistoryEntry };

// The starting text is the person's own post, written in their language (they can edit it).
function templateText({ kind, entry }: Template, t: Translate, lang: Lang) {
  if (kind !== "placed") return t("feed.compose.signedUp", { event: entry.tournamentName });
  const place = ordinalFor(lang, entry.placement!);
  return entry.numEntrants
    ? t("feed.compose.placedOf", { place, n: entry.numEntrants, event: entry.tournamentName })
    : t("feed.compose.placed", { place, event: entry.tournamentName });
}

const POLL_LENGTH_KEYS: Record<number, MessageKey> = { 1: "feed.poll.1h", 24: "feed.poll.1d", 72: "feed.poll.3d", 168: "feed.poll.1w" };

/**
 * Write a post or a reply. On the main feed, people with a linked start.gg account
 * also get one-tap "Share a result" / "I signed up" templates.
 */
export default function PostComposer({
  parentId,
  replyTo,
  rulesetId,
  quoteOf,
  onPosted,
  defaultGame = "general",
  results: givenResults,
  signups: givenSignups,
  templates,
  placeholder,
  compact = false,
  autoFocus = false,
}: {
  /** Puts the cursor in the box as it opens (a reply box someone just asked for). */
  autoFocus?: boolean;
  /** Starts as one line and opens to three when you click into it (the Feed, round 1310: the posts sit higher). */
  compact?: boolean;
  parentId?: string;
  replyTo?: string; // replying to a reply inside a thread
  rulesetId?: string; // posting into a ruleset's discussion
  quoteOf?: string; // quoting another post
  onPosted?: () => void;
  defaultGame?: FeedGame;
  results?: HistoryEntry[];
  signups?: HistoryEntry[];
  /** The "share a result" choices, still on their way from start.gg (round 554): the Feed shows at
   * once and the buttons appear when these arrive, instead of the whole Feed waiting for them. */
  templates?: Promise<{ results: HistoryEntry[]; signups: HistoryEntry[] }> | null;
  placeholder?: string;
}) {
  const t = useT();
  const [arrived, setArrived] = useState<{ results: HistoryEntry[]; signups: HistoryEntry[] } | null>(null);
  useEffect(() => {
    let alive = true;
    // A promise sent from the server arrives as React's own "thenable", whose .then returns nothing, so
    // .then(…).catch(…) on it crashed the Feed (rounds 554-555). Promise.resolve turns it into a real one.
    if (templates) Promise.resolve(templates).then((v) => alive && setArrived(v)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [templates]);
  const results = givenResults ?? arrived?.results ?? [];
  const signups = givenSignups ?? arrived?.signups ?? [];
  const lang = useLang();
  const [template, setTemplate] = useState<Template | null>(null);
  const [picker, setPicker] = useState<null | "placed" | "signed_up">(null);
  const [body, setBody] = useState("");
  const [opened, setOpened] = useState(false); // a compact box, once clicked into or typed in, stays open
  const [game, setGameState] = useState<FeedGame>(defaultGame);
  const [character, setCharacter] = useState("");
  // The game follows the Feed tab you're on (round 721). Switching tabs keeps this same composer on
  // screen, so its first game stuck and had to be picked by hand for every post. A game you picked
  // yourself for a post you've started writing stays until you post it.
  const [tabGame, setTabGame] = useState<FeedGame>(defaultGame);
  const [pickedGame, setPickedGame] = useState(false);
  if (tabGame !== defaultGame) {
    setTabGame(defaultGame);
    if (!pickedGame || !body.trim()) {
      setPickedGame(false);
      setGameState(defaultGame);
      setCharacter(""); // characters differ per game
    }
  }
  const [images, setImages] = useState<DraftImage[]>([]);
  const [videos, setVideos] = useState<DraftVideo[]>([]);
  // A poll (new posts only): null = no poll.
  const [poll, setPoll] = useState<{ options: string[]; hours: number } | null>(null);
  const [spoiler, setSpoiler] = useState(false); // hides the post (results) until readers tap it
  // "Also share to Reels" (round 460): offered when a new post links a Twitch clip or YouTube Short.
  const [toReels, setToReels] = useState(true);
  const canPoll = !parentId && !rulesetId && !quoteOf;

  // @mention suggestions: when the word before the cursor starts with @, suggest people.
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [mention, setMention] = useState<{ start: number; end: number; at: number; people: { tag: string; handle: string; avatarUrl: string | null }[] } | null>(null);
  const mentionList = useId();
  const mentionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mentionAsk = useRef(0); // only the latest lookup's answer is shown (round 630)
  const lookForMention = (text: string, caret: number) => {
    const m = text.slice(0, caret).match(/(?:^|[^\w&])@([A-Za-z0-9_]{1,20})$/);
    if (mentionTimer.current) clearTimeout(mentionTimer.current);
    const ask = ++mentionAsk.current;
    if (!m) return setMention(null);
    const start = caret - m[1].length - 1;
    mentionTimer.current = setTimeout(async () => {
      const people = await suggestHandles(m[1]).catch(() => []);
      if (ask === mentionAsk.current) setMention({ start, end: caret, at: 0, people });
    }, 200);
  };
  /** Puts the list away, also one still being looked up: its places in the text are gone once the text is replaced. */
  const closeMentions = useCallback(() => {
    if (mentionTimer.current) clearTimeout(mentionTimer.current);
    mentionAsk.current++;
    setMention(null);
  }, []);
  const pickMention = (handle: string) => {
    if (!mention) return;
    const next = `${body.slice(0, mention.start)}@${handle} ${body.slice(mention.end)}`;
    setBody(next);
    setMention(null);
    requestAnimationFrame(() => {
      const pos = mention.start + handle.length + 2;
      textarea.current?.focus();
      textarea.current?.setSelectionRange(pos, pos);
    });
  };

  // Drafts: what you're writing is kept in this browser, so a refresh or a closed tab doesn't lose
  // it (one draft per place: the feed, each reply box, each quote).
  const draftKey = `smashy-draft:${replyTo ?? parentId ?? (quoteOf ? `quote:${quoteOf}` : null) ?? rulesetId ?? "feed"}`; // quote: its own draft (round 630)
  const lastOk = useRef<number | undefined>(undefined); // the newest post this box is known to have sent
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(draftKey);
    } catch {}
    // This also runs on coming back to a kept page. If the post went up meanwhile, the effect below has just emptied
    // the box, and what was saved is that post.
    const sent = lastOk.current;
    if (saved) void Promise.resolve().then(() => lastOk.current === sent && setBody((cur) => cur || saved!));
  }, [draftKey]);
  useEffect(() => {
    if (template) return; // a "share a result" text is on top for now: the draft under it stays saved
    try {
      if (body.trim()) window.localStorage.setItem(draftKey, body.slice(0, POST_MAX_LENGTH * 10));
      else window.localStorage.removeItem(draftKey);
    } catch {}
  }, [body, draftKey, template]);
  const uploading = images.some((i) => i.status === "uploading");
  const videoUploading = videoBusy(videos);
  const addImages = useAddImages(images, setImages, videos.length);
  const mediaCount = images.length + videos.length; // up to 4 in any mix, at most 2 videos
  const [dragging, setDragging] = useState(false);
  const setGame = (g: FeedGame) => {
    setGameState(g);
    setCharacter(""); // characters differ per game
  };
  // Show what a hashtag like #SSBU_CLOUD will tag, before posting.
  const tagged = !character ? characterFromText(body, game === "general" ? null : game) : null;
  const offline = () => ({ error: t("common.offline") });
  const [plainState, plainAction, plainPending] = useActionState<ComposeState, FormData>(answerOffline(createPost, offline), {});
  const [tplState, tplAction, tplPending] = useActionState<ComposeState, FormData>(answerOffline(createTemplatePost, offline), {});
  const action = template ? tplAction : plainAction;
  const state = template ? tplState : plainState;
  const pending = plainPending || tplPending;

  // What was being written before a "share a result" text took its place: put back when that's removed or posted
  // (round 1625; picking a result used to wipe a half-written post).
  const under = useRef("");
  const postButton = useRef<HTMLButtonElement>(null);

  // Clear the box after a successful post.
  useEffect(() => {
    const ok = plainState.ok ?? 0;
    const ok2 = tplState.ok ?? 0;
    const latest = Math.max(ok, ok2);
    if (latest > (lastOk.current ?? 0)) { // newer only: a failed post after a shared result must not count as posted
      lastOk.current = latest;
      const problem = (ok2 > ok ? tplState : plainState).error; // it's up, but a photo or the poll isn't
      if (!problem) {
        hitSpark(postButton.current);
        showToast(t("feed.compose.posted"));
      } else if (onPosted) showToast(problem); // this box is about to close, and the message with it
      closeMentions();
      if (ok2 > ok) {
        setTemplate(null); // eslint-disable-line react-hooks/set-state-in-effect -- the server's answer is what empties the box
        setBody(under.current);
        under.current = "";
        setSpoiler(false);
        onPosted?.();
        askForReviewAfterWin();
        return;
      }
      setBody(""); // clear the box once the server confirms the post
      // The draft goes here too: a reply or quote box closes below, before the effect that keeps drafts sees it empty,
      // and opened again with the posted text in it.
      try {
        window.localStorage.removeItem(draftKey);
      } catch {}
      setImages([]);
      setVideos([]);
      setPoll(null);
      setSpoiler(false);
      // Back to the tab's game for the next post.
      setPickedGame(false);
      setGameState(defaultGame);
      setCharacter("");
      onPosted?.();
      askForReviewAfterWin(); // a post went up: a good moment to ask for a store rating (round 643)
    }
  }, [plainState, tplState, onPosted, defaultGame, t, draftKey, closeMentions]);

  const choose = (picked: Template) => {
    closeMentions();
    if (!template) under.current = body;
    setTemplate(picked);
    setBody(templateText(picked, t, lang));
    setPicker(null);
  };

  const remaining = POST_MAX_LENGTH - body.length;
  const options = picker === "placed" ? results : signups;
  // Pressing Post with one of these says what's wrong, instead of a dead button or a post without its photo.
  const [tried, setTried] = useState(false);
  const problem = template
    ? null
    : images.some((i) => i.status === "error") || videos.some((v) => v.status === "error")
      ? t("feed.compose.mediaFailed")
      : poll && poll.options.filter((o) => o.trim()).length < 2
        ? t("feed.err.pollMin")
        : null;
  const message = remaining < 0 ? t("feed.err.tooLong", { n: POST_MAX_LENGTH }) : ((tried && problem) || (!pending && state.error));
  const rows = parentId ? 2 : compact && !opened && !body ? 1 : 3;

  return (
    <form
      action={action}
      onSubmit={(e) => {
        setTried(!!problem);
        if (problem) return e.preventDefault();
        keepValuesOnSubmit(action)(e);
      }}
      // Drop photos anywhere on the box (desktop).
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault(); // always: otherwise the browser opens the dropped file in place of the page
        if (!template) setDragging(true);
      }}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setDragging(false)}
      onDrop={(e) => {
        setDragging(false);
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        if (!template) void addImages(Array.from(e.dataTransfer.files));
      }}
      // The main composer is a card; reply boxes stay a plain row under the post.
      className={`flex flex-col gap-2 px-4 py-3 ${parentId ? "border-b border-line" : "card mx-3 mt-3"} ${dragging ? "bg-surface outline-2 -outline-offset-4 outline-dashed outline-brand" : ""}`}
    >
      {parentId && <input type="hidden" name="parent_id" value={parentId} />}
      {replyTo && <input type="hidden" name="reply_to" value={replyTo} />}
      {spoiler && <input type="hidden" name="spoiler" value="on" />}
      {rulesetId && <input type="hidden" name="ruleset_id" value={rulesetId} />}
      {quoteOf && <input type="hidden" name="quote_of" value={quoteOf} />}
      {!template && <input type="hidden" name="media" value={mediaField(images, videos)} />}
      {!template && poll && (
        <>
          <input type="hidden" name="poll_options" value={JSON.stringify(poll.options)} />
          <input type="hidden" name="poll_hours" value={poll.hours} />
        </>
      )}
      {template && (
        <>
          <input type="hidden" name="kind" value={template.kind} />
          <input type="hidden" name="event_id" value={template.entry.eventId} />
          <div className="flex items-center justify-between rounded-[3px] bg-surface-2 px-3 py-2 text-sm">
            <span className="truncate">
              {template.kind === "placed" ? t("feed.compose.result") : t("feed.compose.signup")}: <b>{template.entry.tournamentName}</b>
            </span>
            <button type="button" onClick={() => { closeMentions(); setTemplate(null); setBody(under.current); under.current = ""; }} className="shrink-0 px-2 py-1 text-muted underline">{t("feed.compose.remove")}</button>
          </div>
        </>
      )}

      <textarea
        name="body"
        value={body}
        ref={textarea}
        onChange={(e) => {
          setBody(e.target.value);
          lookForMention(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (!mention || !mention.people.length || e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault(); // only the list closes, not the "Quote post" window around it
            setMention(null);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const n = mention.people.length;
            setMention({ ...mention, at: (mention.at + (e.key === "ArrowDown" ? 1 : n - 1)) % n });
          }
          if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) {
            e.preventDefault();
            pickMention(mention.people[mention.at].handle);
          }
        }}
        // Paste a screenshot straight into the box.
        onPaste={(e) => {
          if (template || !e.clipboardData.files.length || e.clipboardData.types.includes("text/plain")) return;
          e.preventDefault();
          void addImages(Array.from(e.clipboardData.files));
        }}
        // No maxLength: it cut the end off a long paste without a word. Too long is said below, and can't be sent.
        readOnly={pending}
        autoFocus={autoFocus}
        aria-autocomplete="list"
        aria-controls={mention?.people.length ? mentionList : undefined}
        aria-activedescendant={mention?.people.length ? `${mentionList}-${mention.at}` : undefined}
        onFocus={() => setOpened(true)}
        // Grows with the text where the browser can, so a longer post isn't written through a three-line slot.
        rows={rows}
        style={{ minHeight: `${rows}lh` }}
        placeholder={placeholder ?? t("feed.compose.placeholder")}
        aria-label={parentId ? t("feed.compose.writeReply") : t("feed.compose.writePost")}
        className="max-h-[45dvh] w-full resize-none bg-transparent text-base outline-none [field-sizing:content] placeholder:text-muted"
      />
      {mention && mention.people.length > 0 && (
        <ul id={mentionList} role="listbox" aria-label={t("feed.compose.mentions")} className="menu-pop -mt-1 pop-panel flex flex-col p-1 text-sm">
          {mention.people.map((p, i) => (
            <li
              key={p.handle}
              id={`${mentionList}-${i}`}
              role="option"
              aria-selected={i === mention.at}
              onMouseDown={(e) => e.preventDefault()} // the cursor stays in the text
              onClick={() => pickMention(p.handle)}
              className={`flex cursor-pointer items-center gap-2 rounded-[3px] px-2 py-2 hover:bg-surface ${i === mention.at ? "bg-[var(--plane-3)]" : ""}`}
            >
                <Avatar name={p.tag} src={p.avatarUrl} size="sm" className="h-6 w-6" />
                <span className="truncate font-semibold">{p.tag}</span>
                <span className="truncate text-muted">@{p.handle}</span>
            </li>
          ))}
        </ul>
      )}
      {!template && <DraftImages images={images} setImages={setImages} />}
      {!template && <DraftVideosView videos={videos} setVideos={setVideos} />}
      {!template && poll && (
        <fieldset className="flex flex-col gap-1.5 rounded-[4px] bg-[var(--plane-2)] p-3">
          <legend className="float-left text-sm font-semibold">{t("feed.poll.legend")}</legend>
          {poll.options.map((opt, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                value={opt}
                autoFocus={i !== 1} // the first when the poll opens, a new one when it's added
                maxLength={POLL_MAX_OPTION}
                onChange={(e) => setPoll({ ...poll, options: poll.options.map((o, j) => (j === i ? e.target.value : o)) })}
                placeholder={t(i >= 2 ? "feed.poll.choiceOptional" : "feed.poll.choice", { n: i + 1 })}
                aria-label={t("feed.poll.choice", { n: i + 1 })}
                className="field min-w-0 flex-1 py-1.5"
              />
              {i >= 2 && (
                <button type="button" onClick={() => setPoll({ ...poll, options: poll.options.filter((_, j) => j !== i) })} className="btn btn-sm btn-ghost" aria-label={t("feed.poll.removeChoice", { n: i + 1 })}>
                  <Icon name="close" />
                </button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {poll.options.length < 4 && (
              <button type="button" onClick={() => setPoll({ ...poll, options: [...poll.options, ""] })} className="btn btn-sm btn-ghost">{t("feed.poll.addChoice")}</button>
            )}
            <label className="ml-auto flex items-center gap-1 text-sm text-muted">
              {t("feed.poll.openFor")}
              <select value={poll.hours} onChange={(e) => setPoll({ ...poll, hours: Number(e.target.value) })} className="field px-2 py-1 text-sm text-foreground">
                {POLL_LENGTHS.map((h) => <option key={h} value={h}>{t(POLL_LENGTH_KEYS[h])}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => setPoll(null)} className="btn btn-sm btn-ghost text-danger">{t("feed.poll.remove")}</button>
          </div>
        </fieldset>
      )}

      {picker && (
        <div className="max-h-56 overflow-y-auto rounded-[4px] bg-[var(--plane-2)]">
          {options.length === 0 ? (
            <p className="p-3 text-sm text-muted">
              {picker === "placed" ? t("feed.compose.noResults") : t("feed.compose.noSignups")}
            </p>
          ) : (
            options.map((entry) => (
              <button
                key={entry.eventId}
                type="button"
                onClick={() => choose({ kind: picker, entry })}
                className="flex w-full items-center gap-3 border-b border-line px-3 py-2 text-left text-sm last:border-0 hover:bg-surface"
              >
                <span className="w-10 shrink-0 font-bold">{picker === "placed" ? ordinalFor(lang, entry.placement!) : <Icon name="calendar" />}</span>
                <span className="min-w-0 flex-1 truncate">{entry.tournamentName}</span>
                <span className="shrink-0 text-xs text-muted">{formatEventDate(entry.startAt, entry.timezone, lang)}</span>
              </button>
            ))
          )}
        </div>
      )}

      {/* One row on a computer (round 920, Matthew): tighter gaps and button padding, "Result" and "Signed up"
          without icons, and Spoiler as its eye alone (its name is the tooltip and the screen-reader label). */}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-line pt-2.5 [&_.btn-sm]:px-2">
        {!template && <AddPhotoButton full={mediaCount >= MAX_IMAGES} onFiles={addImages} />}
        {!template && <AddVideoButton setVideos={setVideos} full={videos.length >= MAX_POST_VIDEOS || mediaCount >= MAX_IMAGES} />}
        {!template && canPoll && !poll && (
          <button type="button" onClick={() => setPoll({ options: ["", ""], hours: 24 })} className="btn btn-sm btn-ghost" aria-label={t("feed.compose.addPoll")} title={t("feed.compose.addPoll")}>
            <Icon name="chart" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSpoiler(!spoiler)}
          aria-pressed={spoiler}
          title={t("feed.compose.spoilerTitle")}
          aria-label={t("feed.compose.spoilerLabel")}
          className={`btn btn-sm ${spoiler ? "btn-outline border-brand text-brand" : "btn-ghost"}`}
        >
          <Icon name="eyeOff" />{spoiler && <span aria-hidden="true"><Icon name="check" /></span>}
        </button>
        {!parentId && !rulesetId && !template && (
          <>
            <select
              name="game"
              value={game}
              onChange={(e) => {
                setGame(e.target.value as FeedGame);
                setPickedGame(true);
              }}
              aria-label={t("feed.compose.game")}
              className="field px-2 py-1 text-sm"
            >
              <option value="general">{t("feed.tab.general")}</option>
              <GameOptions />
            </select>
            {game !== "general" && (
              <select
                name="character"
                value={character}
                onChange={(e) => setCharacter(e.target.value)}
                aria-label={t("feed.compose.character")}
                className="field max-w-36 px-2 py-1 text-sm"
              >
                <option value="">{t("feed.compose.characterPick")}</option>
                {CHARACTERS[game].map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
              </select>
            )}
            {(results.length > 0 || signups.length > 0) && (
              <>
                <button type="button" onClick={() => setPicker(picker === "placed" ? null : "placed")} aria-expanded={picker === "placed"} className="btn btn-sm btn-outline">
                  {t("feed.compose.shareResult")}
                </button>
                <button type="button" onClick={() => setPicker(picker === "signed_up" ? null : "signed_up")} aria-expanded={picker === "signed_up"} className="btn btn-sm btn-outline">
                  {t("feed.compose.iSignedUp")}
                </button>
              </>
            )}
          </>
        )}
        {/* Together at the right edge, also when the row wraps on a phone; the count shows once it matters (round 1625). */}
        <span className="ml-auto flex items-center gap-2">
        {remaining <= 100 && <span className={`text-xs tabular-nums ${remaining < 0 ? "font-semibold text-danger" : remaining < 50 ? "text-brand" : "text-muted"}`}>{remaining}</span>}
        <button ref={postButton} disabled={pending || uploading || videoUploading || !body.trim() || remaining < 0} aria-busy={pending || uploading || videoUploading} className="btn btn-md btn-primary">
          {pending ? t("share.posting") : uploading ? t("feed.compose.addingPhotos") : videoUploading ? t("feed.compose.addingVideo") : parentId ? t("feed.compose.reply") : t("feed.compose.post")}
        </button>
        </span>
      </div>
      {!parentId && !rulesetId && !template && !spoiler && firstClipLinkIn(body) && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="to_reels" checked={toReels && game !== "general"} disabled={game === "general"} onChange={(e) => setToReels(e.target.checked)} className="mt-0.5 h-4 w-4" />
          <span>
            {t("feed.compose.toReels")}
            <span className="block text-xs text-muted">{t(game === "general" ? "feed.compose.toReelsPickGame" : "feed.compose.toReelsHint")}</span>
          </span>
        </label>
      )}
      {tagged && !parentId && !template && (
        <p className="text-xs text-muted">
          {t("feed.compose.willTag", { character: characterName(tagged.game, tagged.character) ?? tagged.character, game: GAMES[tagged.game].short })}
        </p>
      )}
      {message && <p role="alert" className="text-sm text-danger">{message}</p>}
    </form>
  );
}
