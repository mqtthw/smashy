"use client";

import Icon from "@/components/ui/Icon";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Form from "next/form";
import Link from "next/link";
import { clipUrl, embedUrl, platformName } from "@/lib/reelLinks";
import type { Reel } from "@/lib/reels";
import { GAMES, type GameKey } from "@/lib/games";
import { YouTubeNotice } from "./ClipEmbed";
import LiveReportButton from "@/components/play/LiveReportButton";
import ShareButton from "@/components/ui/ShareButton";
import { myLikedClipIds, mySavedClipIds, toggleReelLike, toggleSavedClip } from "@/app/reels/actions";
import { toggleLike } from "@/app/feed-actions";
import { sendPress } from "@/components/feed/LikeButton";
import { runAction, showToast } from "@/components/ui/Toaster";
import TranslateButton from "@/components/ui/TranslateButton";
import ReelAge from "./ReelAge";
import { useLang, useT } from "@/lib/i18n/client";
import type { Lang, MessageKey, Values } from "@/lib/i18n/base";
import SignInLink from "@/components/ui/SignInLink";
import NewTab from "@/components/ui/NewTab";
import { seenCookieString } from "@/lib/reelSeenCookie";
import { LunarComboDetails, LunarComboPlayer, lunarComboTitle } from "./LunarCombo";
import { hitSpark } from "@/lib/hitSpark";
import { withOwnPresses } from "./ownPresses";
import { wheelStart, wheelStep } from "./wheelStep";
import "./reels.css";

type TFn = (key: MessageKey, values?: Values) => string;

const noop = () => () => {};

// Clips watched on this device, oldest first. Kept only in this browser; the ids are sent with each
// batch request so watched clips come last (they're public clip ids, nothing about the viewer).
const SEEN_KEY = "smashy-reels-seen";
const MAX_SEEN = 300;
const WATCHED_AFTER_MS = 2000; // on screen this long counts as watched (not just scrolled past)
const HINT_KEY = "smashy-reels-hint"; // the "swipe up" hint shows until someone moves to a second clip
const SOUND_KEY = "smashy-reels-sound"; // "0" = this person turned sound off
const FIT_KEY = "smashy-reels-fit"; // "whole" = this person wants wide clips shown whole on a phone (round 815)
const FIT_EVENT = "smashy:reels-fit";

/**
 * On a phone, a wide Twitch clip can fill the screen (zoomed in, its left and right edges cut off) instead of
 * sitting as a thin strip in the middle (round 815). The whole clip is the default (Matthew, round 816: fill cut
 * off the percent and stock counts and Twitch's own buttons); a button on the clip switches to "Fill screen",
 * and the choice is remembered on this device. Wider screens always show the whole clip.
 */
function useWholeClip(): [boolean, (whole: boolean) => void] {
  const whole = useSyncExternalStore(
    (cb) => {
      window.addEventListener(FIT_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(FIT_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => {
      try {
        return window.localStorage.getItem(FIT_KEY) !== "fill";
      } catch {
        return true;
      }
    },
    () => true,
  );
  const set = (next: boolean) => {
    try {
      window.localStorage.setItem(FIT_KEY, next ? "whole" : "fill");
    } catch {}
    window.dispatchEvent(new Event(FIT_EVENT));
  };
  return [whole, set];
}

function readSeen(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Copies the watched list into the cookie the Reels page request carries (lib/reelSeenCookie.ts). */
function writeSeenCookie(seen: readonly string[]) {
  try {
    document.cookie = seenCookieString(seen);
  } catch {
    // cookies blocked: the page falls back to asking again after it loads
  }
}

function markSeen(clipId: string) {
  try {
    const next = [...readSeen().filter((id) => id !== clipId), clipId].slice(-MAX_SEEN);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    writeSeenCookie(next);
  } catch {
    // storage blocked (private mode): just don't remember
  }
}

const compactEn = new Intl.NumberFormat("en-US", { notation: "compact" });
const compactEs = new Intl.NumberFormat("es", { notation: "compact" });
const compactJa = new Intl.NumberFormat("ja-JP", { notation: "compact" });
const compactFr = new Intl.NumberFormat("fr-FR", { notation: "compact" });
const compactFor = (lang: Lang) => (lang === "es" ? compactEs : lang === "ja" ? compactJa : lang === "fr" ? compactFr : compactEn);

function vodTime(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h${String(m).padStart(2, "0")}m${String(s % 60).padStart(2, "0")}s`;
}

/** One round button in the clip's action row, with a small label or count under it. */
function Action({ label, count, children }: { label: string; count?: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-col items-center gap-0.5 text-[11px] font-semibold text-white/80">
      {children}
      <span aria-hidden="true">{count ?? label}</span>
    </span>
  );
}
const roundBtn = "flex h-11 w-11 items-center justify-center rounded-[4px] bg-white/10 text-white transition hover:bg-white/20 active:scale-95";

/** The ⋯ menu: watch the full set, open on Twitch/YouTube, report. */
function MoreMenu({ reel, signedIn, active }: { reel: Reel; signedIn: boolean; active: boolean }) {
  const t = useT();
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!active && ref.current) ref.current.open = false; // moved to another clip
  }, [active]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    // Escape closes it and puts the keyboard back on the button (round 1625).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !ref.current) return;
      const inside = ref.current.contains(document.activeElement);
      ref.current.open = false;
      if (inside) ref.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <details ref={ref} className="relative" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className={`${roundBtn} cursor-pointer list-none [&::-webkit-details-marker]:hidden`} aria-label={t("media.reels.more")}>
        <Icon name="more" className="h-5 w-5" />
      </summary>
      <div className="menu-pop menu-pop-up absolute bottom-12 right-0 z-30 flex w-56 flex-col gap-1 rounded-[4px] border border-white/20 bg-neutral-900 p-2 text-sm text-white shadow-xl">
        {reel.post ? (
          // A video from a post: everything (replies, reporting) happens on the post.
          <Link href={`/post/${reel.post.id}`} className="rounded-[2px] px-3 py-2 hover:bg-white/10">{t("media.reels.openPost")}</Link>
        ) : (<>
        {reel.videoId && reel.vodOffset !== null && (
          <a href={`https://www.twitch.tv/videos/${reel.videoId}?t=${vodTime(Math.max(0, reel.vodOffset - 60))}`} target="_blank" rel="noopener noreferrer" className="rounded-[2px] px-3 py-2 hover:bg-white/10">
            {t("media.reels.watchFullSet")}&nbsp;<Icon name="external" />
          <NewTab /></a>
        )}
        {/* A Lunar Melee combo isn't on Twitch; its details link to Lunar. */}
        {!reel.lunar && (
          <a href={clipUrl({ platform: reel.platform === "youtube" ? "youtube" : "twitch", clipId: reel.clipId })} target="_blank" rel="noopener noreferrer" className="rounded-[2px] px-3 py-2 hover:bg-white/10">
            {t(reel.platform === "youtube" ? "media.reels.openYouTube" : "media.reels.openTwitch")}&nbsp;<Icon name="external" />
          <NewTab /></a>
        )}
        {!reel.fromYouTubeSearch && <Link href={`/reels/${encodeURIComponent(reel.clipId)}`} className="rounded-[2px] px-3 py-2 hover:bg-white/10">{t("media.reels.clipPage")}</Link>}
        {reel.fromYouTubeSearch && <p className="px-3 py-2 text-xs text-white/60">{t("media.reels.fromYouTubeSearchNote")}</p>}
        {signedIn && !reel.fromYouTubeSearch && (
          <span className="px-3 py-2">
            <LiveReportButton kind="reel" targetId={reel.clipId} above className="text-sm text-white/70 hover:text-white" />
          </span>
        )}
        </>)}
      </div>
    </details>
  );
}

type ItemProps = {
  reel: Reel;
  active: boolean;
  hostname: string | null;
  signedIn: boolean;
  liked: boolean;
  likedAtLoad: boolean; // already counted in reel.likes when it loaded
  saved: boolean;
  onLike: (liked: boolean) => void;
  onSave: (saved: boolean) => void;
  onSettled: (kind: "like" | "save", shown: boolean) => void; // a tap was answered, leaving the button as `shown`
  frameRef?: (el: HTMLIFrameElement | null) => void;
  sound: boolean;
  soundPress: number; // goes up each time someone presses the sound button / "Tap for sound"
  onEnded?: () => void; // a post's video finished playing
  near: boolean; // on screen or one away: its still picture is fetched ahead, so it's there when you arrive
  soundHint: boolean; // "Tap for sound"
  nextHint: boolean; // "Swipe up for the next clip"
  onSoundHint: () => void;
  onNextHint: () => void;
};

/** A video from a post, played by the browser itself (Smashy stores the file). */
function PostVideoPlayer({ src, poster, sound, title, onEnded }: { src: string; poster: string | null; sound: boolean; title: string; onEnded?: () => void }) {
  const t = useT();
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  // React only sets "muted" when the element is created, so keep it in step with the sound button here.
  useEffect(() => {
    if (ref.current) ref.current.muted = !sound;
  }, [sound, failed]);
  if (failed) {
    return (
      <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center text-sm text-white/80">
        {t("media.reels.videoFailed")}
        <button type="button" onClick={() => setFailed(false)} className="btn btn-sm btn-primary">{t("browse.tryAgain")}</button>
      </div>
    );
  }
  return (
    <video
      ref={ref}
      src={src}
      poster={poster ?? undefined}
      autoPlay
      muted={!sound}
      playsInline
      controls
      preload="auto"
      onEnded={onEnded}
      onError={() => setFailed(true)}
      aria-label={title}
      className="h-full w-full bg-black object-contain"
    />
  );
}

// A wide clip filling a phone screen: the box takes the full height and width, and the player inside is as
// tall as the box and 16:9 wide, centred, so its sides run off the screen (round 815).
const FILL_BOX = "max-md:aspect-auto max-md:h-full max-md:rounded-none max-md:ring-0";
const FILL_FRAME = "max-md:absolute max-md:left-1/2 max-md:top-0 max-md:aspect-video max-md:w-auto max-md:max-w-none max-md:-translate-x-1/2";

/**
 * One clip, full screen: the player on a blurred copy of its own thumbnail, then the title and the
 * action row. Only the clip on screen loads a player (muted, autoplay); the rest show a still.
 */
function ReelItem({ reel, active, hostname, signedIn, liked: clipLiked, likedAtLoad: clipLikedAtLoad, saved, onLike, onSave, onSettled, frameRef, sound, soundPress, onEnded, near, soundHint, nextHint, onSoundHint, onNextHint }: ItemProps) {
  const t = useT();
  const compact = compactFor(useLang());
  const post = reel.post;
  const tall = reel.platform === "youtube" || (!!post && post.height > post.width);
  // A Lunar Melee combo (round 1152): Smashy's replay player in the box and the combo's own details, with the same
  // like, comment, save and share buttons as every other reel.
  const combo = reel.lunar;
  const title = combo ? lunarComboTitle(t, combo) : reel.title;
  const [whole, setWhole] = useWholeClip();
  const canFill = !tall && !post && reel.platform === "twitch"; // Smashy's own videos keep their player as is
  const fill = canFill && !whole;
  // A post's video: the heart likes the post itself.
  const [postLiked, setPostLiked] = useState(post?.likedByMe ?? false);
  const liked = post ? postLiked : clipLiked;
  const likedAtLoad = post ? post.likedByMe : clipLikedAtLoad;
  // A Short found live on YouTube for a search (round 716) isn't saved by Smashy: sharing gives its
  // YouTube link, and liking, commenting and saving (which need Smashy's copy) are left out.
  const live = !!reel.fromYouTubeSearch;
  const pagePath = post ? `/post/${post.id}` : live ? clipUrl({ platform: "youtube", clipId: reel.clipId }) : `/reels/${encodeURIComponent(reel.clipId)}`;
  // Twitch's player only takes "muted or not" when it loads, so changing it reloads the clip. Decide it
  // when the clip comes on screen, and again only when someone presses the sound button (not when sound
  // switches on by itself after their first tap, which would restart the clip).
  const [twitchMuted, setTwitchMuted] = useState(!sound);
  const [seen, setSeen] = useState({ active, soundPress });
  if (seen.active !== active || seen.soundPress !== soundPress) {
    setSeen({ active, soundPress });
    if (active) setTwitchMuted(!sound);
  }
  // The player's frame is white until Twitch or YouTube has drawn in it: on a phone a bright box flashed for a second
  // or two (round 1024). It stays see-through over the clip's thumbnail until it has loaded.
  const frameSrc = active && hostname && reel.platform !== "smashy" ? embedUrl({ platform: reel.platform, clipId: reel.clipId }, hostname, true, true, reel.platform === "youtube" || twitchMuted) : "";
  const [frameLoaded, setFrameLoaded] = useState("");
  // Shown after 4 seconds whatever happens, so a player that never says it has loaded can't stay invisible.
  useEffect(() => {
    if (!frameSrc) return;
    const id = setTimeout(() => setFrameLoaded(frameSrc), 4000);
    return () => clearTimeout(id);
  }, [frameSrc]);
  const likes = reel.likes + (liked ? 1 : 0) - (likedAtLoad ? 1 : 0);
  // The heart and the bookmark pop only for a tap here, not when they arrive already filled.
  const [tapped, setTapped] = useState<{ like?: boolean; save?: boolean }>({});
  const like = async (e: React.MouseEvent) => {
    const next = !liked;
    setTapped((cur) => ({ ...cur, like: true }));
    if (next) hitSpark(e.currentTarget.querySelector("svg"));
    if (post) {
      setPostLiked(next);
      const back = await sendPress(`reel-post-like:${post.id}`, liked, next, () => runAction(() => toggleLike(post.id, next)));
      if (back !== null) setPostLiked(back);
      return;
    }
    onLike(next);
    const back = await sendPress(`reel-like:${reel.clipId}`, liked, next, () => runAction(() => toggleReelLike(reel.clipId, next)));
    if (back !== null) onLike(back);
    onSettled("like", back ?? next);
  };
  const save = async () => {
    const next = !saved;
    setTapped((cur) => ({ ...cur, save: true }));
    onSave(next);
    const back = await sendPress(`reel-save:${reel.clipId}`, saved, next, () => runAction(() => toggleSavedClip(reel.clipId, next)));
    if (back !== null) onSave(back);
    onSettled("save", back ?? next);
  };
  // The two first-visit hints sit in the layout, under the clip (round 1625): laid over it they covered tall clips. Once
  // answered they turn invisible but keep their place until the next clip. Any tap answers the sound hint, and buttons
  // that moved as a finger came down would be missed.
  const [kept, setKept] = useState({ sound: soundHint, next: nextHint });
  const keep = { sound: soundHint || (active && kept.sound), next: nextHint || (active && kept.next) };
  if (keep.sound !== kept.sound || keep.next !== kept.next) setKept(keep);

  return (
    // overflow-clip, not -hidden: the blurred backdrop is drawn 25% larger, and a "hidden" box can still be
    // scrolled by the browser, so tapping a report reason slid the whole clip sideways.
    <article className={`reel relative flex h-full flex-col overflow-clip bg-neutral-950 text-white ${canFill && whole ? "max-md:justify-center" : ""}`} aria-label={title || t("media.reels.clip")}>
      {combo && <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,#2a1f6b_0%,transparent_70%)] opacity-60" aria-hidden="true" />}
      {/* Blurred backdrop from the clip's own thumbnail, so wide clips don't float in empty space. Stronger on
          phones (round 827): at 35% the bands above and below a whole wide clip read as flat grey. */}
      {reel.thumbnailUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={reel.thumbnailUrl} alt="" aria-hidden="true" loading={near ? "eager" : "lazy"} decoding="async" className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-35 blur-2xl max-md:opacity-60" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/80" aria-hidden="true" />

      {/* A whole wide clip on a phone (round 818): its area is only as tall as the clip, so the clip and the
          details below it sit together in the middle, instead of the clip floating with empty space around it. */}
      <div className={`reel-player relative flex min-h-0 flex-1 items-center justify-center px-2 pt-14 md:px-16 ${fill ? "max-md:px-0" : ""} ${canFill && whole ? "max-md:flex-none" : ""} ${combo ? "reel-player-combo" : ""}`}>
        {combo ? (
          <div className="reel-frame-combo w-full max-w-3xl">
            <LunarComboPlayer combo={combo} active={active} />
          </div>
        ) : (
        <div className={`relative overflow-hidden rounded-[4px] bg-black ${tall ? "reel-frame-tall aspect-[9/16] h-full max-h-[62dvh] max-w-full" : fill ? `reel-frame-wide aspect-video w-full ${FILL_BOX}` : "reel-frame-wide aspect-video w-full"}`}>
          {active && post ? (
            <PostVideoPlayer src={post.videoUrl} poster={reel.thumbnailUrl} sound={sound} title={reel.title || t("media.reels.clip")} onEnded={onEnded} />
          ) : frameSrc ? (
            <>
              {reel.thumbnailUrl && frameLoaded !== frameSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={reel.thumbnailUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
              )}
              <iframe
                ref={frameRef}
                // Twitch starts with sound when it's on. YouTube always starts muted and is unmuted through
                // its player, so switching sound doesn't restart the Short.
                src={frameSrc}
                onLoad={() => setFrameLoaded(frameSrc)}
                title={reel.title || t("media.reels.frameTitle", { platform: reel.platform === "smashy" ? "Smashy" : platformName(reel.platform) })}
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                style={{ opacity: frameLoaded === frameSrc ? 1 : 0, transition: "opacity 0.15s" }}
                className={`h-full w-full ${fill ? FILL_FRAME : "relative"}`}
              />
            </>
          ) : reel.thumbnailUrl ? (
            // Twitch's or YouTube's own thumbnail (a plain image request, not optimized through Next)
            // eslint-disable-next-line @next/next/no-img-element
            <img src={reel.thumbnailUrl} alt="" loading={near ? "eager" : "lazy"} className="h-full w-full object-cover" />
          ) : null}
        </div>
        )}
      </div>

      <div className="reel-details relative flex flex-col gap-3 px-4 pb-4 pt-3 md:px-16">
        {(keep.sound || keep.next) && (
          <div className="rise flex flex-wrap gap-2">
            {keep.sound && (
              <button type="button" data-reel-sound onClick={onSoundHint} className={`${soundHint ? "" : "invisible"} flex min-h-10 items-center gap-1.5 rounded-[4px] bg-white/15 px-4 py-2 text-left text-sm font-semibold text-white hover:bg-white/25`}>
                <Icon name="volumeOff" className="h-4 w-4" />
                {t("media.reels.tapForSound")}
              </button>
            )}
            {keep.next && (
              <button type="button" onClick={onNextHint} className={`${nextHint ? "" : "invisible"} flex min-h-10 items-center gap-1.5 rounded-[4px] bg-white px-4 py-2 text-left text-sm font-semibold text-black`}>
                {/* With a mouse there's nothing to swipe: say what works there instead (round 1625). */}
                <Icon name="chevronUp" className="h-4 w-4 [@media(hover:hover)_and_(pointer:fine)]:rotate-180" />
                <span className="[@media(hover:hover)_and_(pointer:fine)]:hidden">{t("media.reels.swipeHint")}</span>
                <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">{t("media.reels.nextHint")}</span>
              </button>
            )}
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          {/* Twitch's player shows the clip's title and view count on the clip itself (round 815): here the
              title gets one line and the view count is left out, so they aren't said twice. */}
          {/* One line for Twitch clips (their player shows the title too) and for YouTube Shorts (round 816: a
              tall Short needs the room more than a second line of title). */}
          <h2 className={`title-plain ${!post && (reel.platform === "twitch" || reel.platform === "youtube") ? "line-clamp-1" : "line-clamp-2"} ${combo ? "reel-combo-title" : ""} text-lg font-bold leading-snug drop-shadow`}>{title || t("media.reels.untitled")}</h2>
          {reel.title && !live && !combo && (
            // The word alone was an 18px-tall target (round 1625): taller here, taking up no more room.
            <div className="empty:hidden [&_button]:-my-1 [&_button]:py-1.5"><TranslateButton text={reel.title} source={{ kind: "reel", id: reel.clipId }} tone="dark" /></div>
          )}
          {combo ? <LunarComboDetails combo={combo} /> : (
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-white/75">
            <span className="rounded-[4px] bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">{GAMES[reel.game].short}</span>
            {post ? (
              <>
                <Link href={`/u/${post.authorHandle}`} className="font-semibold text-white/90 hover:underline">{reel.channelName ?? reel.channelLogin}</Link>
                <span>· {t("media.reels.fromPost")}</span>
              </>
            ) : (
              <>
                {/* A long channel name is cut short so the rest of the line ("NEW") stays on it (round 816). */}
                <span className="min-w-0 max-w-[45%] truncate font-semibold text-white/90">{reel.channelName ?? reel.channelLogin}</span>
                {reel.platform !== "twitch" && <span>· {t("media.reels.views", { n: reel.views, count: compact.format(reel.views) })}</span>}
              </>
            )}
            <ReelAge at={reel.createdAt} />
            {/* Fill / whole switch, phones only (round 818): in the details, not on the clip, where it covered
                Twitch's title (and Twitch asks that its player not be covered). */}
            {canFill && (
              <button
                type="button"
                onClick={() => setWhole(!whole)}
                className="reel-fit tap-over ml-auto min-h-6 rounded-[4px] bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25 md:hidden"
              >
                {t(whole ? "media.reels.fillScreen" : "media.reels.wholeClip")}
              </button>
            )}
            {live && <span>· {t("media.reels.fromYouTube")}</span>}
            {reel.sharedBy && (
              <span>
                · {t("media.reels.sharedBy")} <Link href={`/u/${reel.sharedBy.handle}`} className="font-semibold text-white hover:underline">{reel.sharedBy.tag}</Link>
              </span>
            )}
          </p>
          )}
        </div>
        <div className={`flex items-start gap-2 ${live ? "justify-end gap-6" : "justify-between"}`}>
          {!live && <><Action label={t("media.reels.like")} count={likes > 0 ? compact.format(likes) : t("media.reels.like")}>
            {signedIn ? (
              <button type="button" onClick={like} aria-pressed={liked} aria-label={t(liked ? "media.reels.unlike" : "media.reels.like")} className={roundBtn}>
                <Icon name="heart" filled={liked} className={`h-6 w-6 ${liked ? `text-like ${tapped.like ? "hit-pop" : ""}` : ""}`} />
              </button>
            ) : (
              <SignInLink aria-label={t("media.reels.signInToLike")} className={roundBtn}>
                <Icon name="heart" className="h-6 w-6" />
              </SignInLink>
            )}
          </Action>
          <Action label={t("media.reels.comment")} count={reel.comments > 0 ? compact.format(reel.comments) : t("media.reels.comment")}>
            <Link href={pagePath} aria-label={t("media.reels.commentsCount", { n: reel.comments })} className={roundBtn}>
              <Icon name="chat" className="h-6 w-6" />
            </Link>
          </Action></>}
          {!post && !live && <Action label={t(saved ? "media.reels.saved" : "media.reels.save")}>
            {signedIn ? (
              <button type="button" onClick={save} aria-pressed={saved} aria-label={t(saved ? "media.reels.unsave" : "media.reels.saveClip")} className={roundBtn}>
                <Icon name="bookmark" filled={saved} className={`h-6 w-6 ${saved && tapped.save ? "hit-pop" : ""}`} />
              </button>
            ) : (
              <SignInLink aria-label={t("media.reels.signInToSave")} className={roundBtn}>
                <Icon name="bookmark" className="h-6 w-6" />
              </SignInLink>
            )}
          </Action>}
          <Action label={t("media.reels.share")}>
            <ShareButton path={pagePath} title={title || "A clip on Smashy"} label={t("media.reels.shareClip")} className={roundBtn} />
          </Action>
          <Action label={t("media.reels.more")}>
            <MoreMenu reel={reel} signedIn={signedIn} active={active} />
          </Action>
        </div>
        {reel.platform === "youtube" && (
          <div className="text-white/60 [&_a]:text-white/80">
            <YouTubeNotice />
          </div>
        )}
      </div>
    </article>
  );
}

/** "For you" plus one tab per game (each opens /reels?game=...). While searching, the tabs keep the search. */
function GameTabs({ games, current, query, t }: { games: GameKey[]; current: GameKey | null; query: string | null; t: TFn }) {
  const href = (g: GameKey | null) => {
    const p = new URLSearchParams();
    if (g) p.set("game", g);
    if (query) p.set("q", query);
    const qs = p.toString();
    return qs ? `/reels?${qs}` : "/reels";
  };
  // The chosen game can be past the edge on a phone: bring its tab into the row (only the row moves).
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (!row.current || !on) return;
    const past = on.getBoundingClientRect().right - row.current.getBoundingClientRect().right + 32;
    if (past > 0) row.current.scrollLeft += past;
  }, [current]);
  const tab = (active: boolean) =>
    `shrink-0 rounded-[4px] px-3 py-2.5 text-sm leading-5 md:py-2 font-semibold transition ${active ? "bg-[var(--select)] text-[var(--on-select)]" : "bg-black/70 text-white/90 hover:bg-black"}`;
  return (
    // The last tab fades out at the edge (instead of being cut off) to show the row scrolls.
    <nav ref={row} aria-label={t("media.reels.chooseGame")} className="flex min-w-0 gap-1.5 overflow-x-auto pr-4 [mask-image:linear-gradient(to_right,black_calc(100%-1.5rem),transparent)] [scrollbar-width:none]">
      <Link href={href(null)} className={tab(current === null)} aria-current={current === null ? "page" : undefined}>{t(query ? "media.reels.allGames" : "media.reels.forYou")}</Link>
      {games.map((g) => (
        <Link key={g} href={href(g)} className={tab(current === g)} aria-current={current === g ? "page" : undefined}>
          {GAMES[g].short}
        </Link>
      ))}
    </nav>
  );
}

const NONE_SEEN: readonly string[] = [];

export default function ReelFeed({
  initial,
  hasMore: initialHasMore,
  loadMore,
  signedIn = false,
  games = [],
  game = null,
  query = null,
  seenApplied = NONE_SEEN,
}: {
  initial: Reel[];
  hasMore: boolean;
  loadMore: (offset: number, seen: string[], game: string | null, query: string | null) => Promise<{ reels: Reel[]; hasMore: boolean }>;
  signedIn?: boolean;
  games?: GameKey[];
  game?: GameKey | null;
  query?: string | null; // search results (round 713) instead of the usual feed
  seenApplied?: readonly string[]; // watched clips the server already put last (from the cookie, round 805)
}) {
  const t = useT();
  const [searchOpen, setSearchOpen] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [reels, setReels] = useState<Reel[]>(initial);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  // Likes already counted in each clip's number when it loaded (so the count doesn't jump).
  const [likedAtLoad, setLikedAtLoad] = useState<Set<string>>(new Set());
  const likesRead = useRef(false);
  // Hearts and bookmarks tapped here and not answered yet (ownPresses.ts).
  const pressedLikes = useRef(new Map<string, boolean>());
  const pressedSaves = useRef(new Map<string, boolean>());
  useEffect(() => {
    if (!signedIn) return;
    void mySavedClipIds().then((ids) => setSavedIds(withOwnPresses(ids, pressedSaves.current))).catch(() => {});
    void myLikedClipIds()
      .then((ids) => {
        // Only the first time: this runs again when you come back to Reels, and a like given in between would have been
        // taken off the count (round 1625).
        if (!likesRead.current) setLikedAtLoad(new Set(ids));
        likesRead.current = true;
        setLikedIds(withOwnPresses(ids, pressedLikes.current));
      })
      .catch(() => {});
  }, [signedIn]);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  // Next.js keeps a page you leave alive but hidden (React Activity), so a playing clip kept its sound
  // going after you left Reels (round 503). Hidden = no clip is active: its player goes away, and the
  // clip loads again when you come back. The cleanup runs as the page is hidden; the setup runs again
  // when it's shown. (The pattern in Next's "preserving UI state" guide.)
  const [shown, setShown] = useState(true);
  useLayoutEffect(() => {
    setShown(true); // eslint-disable-line react-hooks/set-state-in-effect -- shown again after being hidden
    // The dark edges on a phone (globals.css, "reels-open"): only while Reels is on screen. Round 818 keyed
    // them on the page being in the document, and Next keeps a page you leave alive but hidden, so the Feed
    // stayed dark after a visit to Reels (round 819).
    document.body.classList.add("reels-open");
    // Back on the clip you left: some browsers forget how far a hidden list was scrolled (round 1625).
    if (activeRef.current > 0) box.current?.querySelector(`[data-index="${activeRef.current}"]`)?.scrollIntoView({ behavior: "instant", block: "start" });
    return () => {
      setShown(false);
      document.body.classList.remove("reels-open");
    };
  }, []);
  // The "swipe up" hint: for people who have never moved past the first clip.
  const hintSeen = useSyncExternalStore(noop, () => {
    try {
      return !!window.localStorage.getItem(HINT_KEY);
    } catch {
      return true;
    }
  }, () => true);
  const [moved, setMoved] = useState(false);
  const hint = !hintSeen && !moved;
  // The server picks the first clips before it knows what this device watched. If any of them were
  // watched already, swap in a reordered first batch before playing anything.
  const [ready, setReady] = useState(false);
  // What was watched when the page opened. It stays the same while scrolling, so every batch is
  // cut from the same order (clips watched during this visit are already on screen anyway).
  const seenAtStart = useRef<string[]>([]);
  const loading = useRef(false);
  const settled = useRef(false); // the first batch is decided
  const [loadFailed, setLoadFailed] = useState(false);
  const frame = useRef<HTMLIFrameElement | null>(null);
  // Twitch only plays embeds when told which site they're on ("parent"); that's known in the browser.
  const hostname = useSyncExternalStore(noop, () => window.location.hostname, () => null);

  // Sound: on by default, but browsers only allow it after the person has tapped, clicked, swiped or
  // pressed a key on the page. Until then clips play muted. Turning it off is remembered on this device.
  const soundPref = useSyncExternalStore(
    (cb) => {
      window.addEventListener("smashy:reels-sound", cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener("smashy:reels-sound", cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => {
      try {
        return window.localStorage.getItem(SOUND_KEY) !== "0";
      } catch {
        return true;
      }
    },
    () => true,
  );
  const setSoundPref = (on: boolean) => {
    try {
      window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
    } catch {}
    window.dispatchEvent(new Event("smashy:reels-sound"));
  };
  const [activated, setActivated] = useState(false);
  const [soundPress, setSoundPress] = useState(0);
  useEffect(() => {
    if (activated) return; // known: nothing left to watch for (the timer used to run for the whole visit)
    const check = () => {
      if (document.querySelector("[data-reel-sound]:active")) return; // being pressed right now: its own click decides
      if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) setActivated(true);
    };
    // Not for the two sound buttons (round 1625): the press counted as "sound is on" before the click arrived, so the first
    // press on the speaker turned sound off, and "Tap for sound" was gone before its click could do anything.
    const on = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest("[data-reel-sound]"))) setActivated(true);
    };
    // Arriving from another Smashy page, the tap that opened Reels already counts (round 1625): the first clip used to
    // start muted and stay muted while the button said "Sound on".
    check();
    // A tap inside the player counts too, but only shows up through navigator.userActivation.
    const t = setInterval(check, 700);
    window.addEventListener("pointerdown", on);
    window.addEventListener("keydown", on);
    window.addEventListener("touchend", on);
    return () => {
      clearInterval(t);
      window.removeEventListener("pointerdown", on);
      window.removeEventListener("keydown", on);
      window.removeEventListener("touchend", on);
    };
  }, [activated]);
  const sound = soundPref && activated;
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  });

  // Lunar Melee's combos are reels like any other since round 1152 (saved by the reels refresh, ranked with the rest).
  const items = reels;

  // Which clips are in the list (the observer below re-attaches whenever this changes, including when
  // the first batch is swapped for a reordered one of the same length).
  const reelIds = items.map((r) => r.clipId).join(",");

  const slidAt = useRef(-Infinity); // when Reels last started sliding to a clip by itself
  const goTo = useCallback((i: number) => {
    const el = box.current?.querySelector<HTMLElement>(`[data-index="${i}"]`);
    slidAt.current = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ behavior: still ? "instant" : "smooth", block: "start" });
  }, []);
  // Clips move on by themselves when one ends, but not from under someone using the ⋯ menu or writing a report in it.
  const menuOpen = useCallback(() => !!box.current?.querySelector("details[open]"), []);

  // The mouse wheel: one turn, one clip (wheelStep.ts).
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const wheel = wheelStart();
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // zooming, or sideways
      if (e.target instanceof Element && e.target.closest("details[open], textarea")) return;
      e.preventDefault();
      const px = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * 800 : e.deltaY;
      const step = wheelStep(wheel, px, performance.now());
      if (step) goTo(Math.max(0, activeRef.current + step));
    };
    // With the mouse over the video, its player gets the wheel and this page only sees itself start to move. Finish that
    // move, instead of letting it slide back. Only with a mouse: a finger decides for itself where to let go.
    let was = 0;
    const onScroll = () => {
      const off = root.scrollTop - activeRef.current * root.clientHeight;
      const away = Math.abs(off) > Math.abs(was);
      was = off;
      if (!away || Math.abs(off) < 30 || Math.abs(off) > 300 || performance.now() - slidAt.current < 900) return;
      if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
      goTo(Math.max(0, activeRef.current + Math.sign(off)));
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("scroll", onScroll, { passive: true });
    // A window changing size moves the list too, without anyone scrolling.
    const onResize = () => {
      slidAt.current = performance.now();
    };
    window.addEventListener("resize", onResize);
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [goTo]);

  // Which clip is on screen: the one at least 60% visible.
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = Number((e.target as HTMLElement).dataset.index);
          setActive(i);
          activeRef.current = i;
          if (i > 0) setMoved(true);
        }
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll<HTMLElement>("[data-index]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [reelIds]);

  useEffect(() => {
    // Once only. This runs again when you come back to Reels, and it used to swap in a new first batch then (you had
    // watched some of the old one), so you landed on a different clip than the one you left (round 1625).
    if (settled.current) return;
    const seen = readSeen();
    seenAtStart.current = seen;
    const seenSet = new Set(seen);
    writeSeenCookie(seen); // so the next visit's first answer is already in order (also for lists from before round 805)
    // The server already put the clips it was told about (the cookie) last. Ask again only when the first
    // batch has a watched clip it didn't know of; when everything has been watched, they simply come back
    // around and there is nothing to swap.
    const told = new Set(seenApplied);
    const needsReorder = !query && initial.some((r) => seenSet.has(r.clipId) && !told.has(r.clipId)); // search results keep their order
    let cancelled = false;
    loading.current = true;
    (needsReorder ? loadMore(0, seen, game, null) : Promise.resolve(null))
      .then((first) => {
        if (cancelled || !first) return;
        setReels(first.reels);
        setHasMore(first.hasMore);
      })
      .catch(() => {}) // keep the original order
      .finally(() => {
        if (cancelled) return;
        loading.current = false;
        settled.current = true;
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [initial, loadMore, game, query, seenApplied]);

  // A clip that stays on screen for a couple of seconds counts as watched; moving on hides the hint.
  const activeId = ready ? items[active]?.clipId : undefined;
  useEffect(() => {
    if (!activeId) return;
    const t = setTimeout(() => markSeen(activeId), WATCHED_AFTER_MS);
    return () => clearTimeout(t);
  }, [activeId]);
  useEffect(() => {
    if (!moved) return;
    try {
      window.localStorage.setItem(HINT_KEY, "1");
    } catch {}
  }, [moved]);

  // YouTube Shorts: move to the next clip when one ends. (Twitch's clip player can't tell us that.)
  // The player only reports its state once told someone is listening, so the "listening" message is
  // sent a few times until it answers. If the Short ends with no clip after it, it plays again; and if
  // the player never answers at all, Reels moves on after the Short's length (so it can't sit frozen).
  const heard = useRef(false);
  const ytCommand = (func: string, args: unknown[] = []) =>
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  const onShortEnded = useCallback(() => {
    if (active + 1 < items.length && !menuOpen()) goTo(active + 1);
    else {
      ytCommand("seekTo", [0, true]);
      ytCommand("playVideo");
    }
  }, [active, items.length, goTo, menuOpen]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || typeof e.data !== "string") return;
      if (e.source !== frame.current?.contentWindow) return; // only the clip on screen
      try {
        const msg = JSON.parse(e.data) as { event?: string; info?: unknown };
        if (!heard.current && soundRef.current) ytCommand("unMute"); // first word from the player: turn sound on
        heard.current = true;
        const state = msg.event === "onStateChange" ? msg.info : msg.event === "infoDelivery" ? (msg.info as { playerState?: number } | null)?.playerState : undefined;
        if (state === 0) onShortEnded();
      } catch {}
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onShortEnded]);
  const current = ready ? items[active] : undefined;
  // A Twitch clip keeps the sound it started with (see ReelItem), so one that started muted is still silent after a tap
  // elsewhere switches sound on. The speaker says so and "Tap for sound" stays: it said "Sound on", and pressing it
  // turned sound off. This follows ReelItem's twitchMuted for the clip on screen.
  const playing = shown ? current?.clipId : undefined;
  const [started, setStarted] = useState({ clip: playing, soundPress, muted: !sound });
  if (started.clip !== playing || started.soundPress !== soundPress) setStarted({ clip: playing, soundPress, muted: !sound });
  const silent = sound && !!playing && current?.platform === "twitch" && started.muted;
  const audible = sound && !silent;
  // Sound switched on or off while a Short is playing.
  useEffect(() => {
    if (current?.platform === "youtube") ytCommand(sound ? "unMute" : "mute");
  }, [sound, current]);
  useEffect(() => {
    heard.current = false;
    if (!current || current.platform !== "youtube") return;
    const hello = () => {
      if (!heard.current) frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
    };
    const timers = [500, 1500, 3000, 6000].map((ms) => setTimeout(hello, ms));
    // Safety net: no word from the player at all -> move on once the Short should be over.
    const length = (current.duration && current.duration > 0 ? current.duration : 60) + 5;
    timers.push(setTimeout(() => {
      if (!heard.current && active + 1 < items.length && !menuOpen()) goTo(active + 1);
    }, length * 1000));
    return () => timers.forEach(clearTimeout);
  }, [current, active, items.length, goTo, menuOpen]);
  // Also say hello as soon as the player has loaded.
  const listenToYouTube = useCallback((el: HTMLIFrameElement | null) => {
    frame.current = el;
    if (!el || !el.src.includes("youtube")) return;
    el.addEventListener("load", () => el.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"));
  }, []);

  // Desktop: arrow keys / J and K move between clips.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+J, Ctrl+K... belong to the browser
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable || t.closest("details, nav, select"))) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        goTo(active + 1);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        goTo(Math.max(0, active - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, goTo]);

  const more = useCallback(async () => {
    if (loading.current || !hasMore || !ready) return;
    loading.current = true;
    try {
      const next = await loadMore(reels.length, seenAtStart.current, game, query);
      const fresh = next.reels.filter((r) => !reels.some((c) => c.clipId === r.clipId));
      setReels((cur) => [...cur, ...fresh.filter((r) => !cur.some((c) => c.clipId === r.clipId))]);
      setHasMore(next.hasMore && fresh.length > 0); // nothing new: the end, not "loading" for good
      setLoadFailed(false);
    } catch {
      setLoadFailed(true); // the card after the last clip offers to try again
      showToast(t("media.reels.loadMoreFailed"));
    } finally {
      loading.current = false;
    }
  }, [hasMore, loadMore, reels, ready, game, query, t]);

  // Load the next batch a few clips before the end.
  useEffect(() => {
    if (active >= items.length - 3) void more();
  }, [active, items.length, more]);

  const closeSearch = () => {
    setSearchOpen(false);
    // The keyboard goes back to the search button, which is only there once the box has closed.
    requestAnimationFrame(() => searchButton.current?.focus());
  };
  // 40px to touch: drawn that size on a phone, 36px and a little around it (the ::after is part of the button) on a computer.
  const roundTop = "relative pointer-events-auto shrink-0 rounded-[4px] bg-black/70 p-2.5 text-white hover:bg-black md:p-2 md:after:absolute md:after:-inset-0.5";
  const searchIcon = <Icon name="search" className="h-5 w-5" />;
  const clearHref = game ? `/reels?game=${game}` : "/reels";
  const topBar = (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 pb-6 pt-3">
    <div className="flex items-center gap-1.5 sm:gap-2">
      <h1 className="sr-only">{t("media.reels.heading")}</h1>
      {searchOpen ? (
        // Search: player tags, characters, channels (the words in clip titles and channel names).
        <Form action="/reels" role="search" className="pointer-events-auto flex min-w-0 flex-1 items-center gap-1.5 rounded-[4px] bg-black py-1 pl-3 pr-1" onSubmit={() => setSearchOpen(false)}>
          {game && <input type="hidden" name="game" value={game} />}
          <input
            name="q"
            type="search"
            required
            autoFocus
            maxLength={60}
            defaultValue={query ?? ""}
            enterKeyHint="search"
            placeholder={t("media.reels.searchPlaceholder")}
            aria-label={t("media.reels.searchLabel")}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
            }}
            className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/50"
          />
          <button type="submit" aria-label={t("media.reels.searchGo")} className="shrink-0 rounded-[4px] bg-white/15 p-1 text-white hover:bg-white/25">{searchIcon}</button>
          <button type="button" onClick={closeSearch} aria-label={t("media.reels.searchClose")} className="shrink-0 rounded-[4px] p-1 text-white/80 hover:bg-white/15">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </Form>
      ) : (<>
      <div className="pointer-events-auto min-w-0 flex-1">
        <GameTabs games={games} current={game} query={query} t={t} />
      </div>
      <button ref={searchButton} type="button" onClick={() => setSearchOpen(true)} aria-label={t("media.reels.searchLabel")} title={t("media.reels.searchLabel")} className={roundTop}>
        {searchIcon}
      </button>
      <button
        type="button"
        onClick={() => {
          setSoundPress((n) => n + 1);
          if (audible) setSoundPref(false);
          else {
            setActivated(true); // this click is the interaction browsers need
            setSoundPref(true);
          }
        }}
        data-reel-sound
        aria-pressed={audible}
        aria-label={t(audible ? "media.reels.soundOnAria" : "media.reels.soundOffAria")}
        title={t(audible ? "media.reels.soundOn" : "media.reels.soundOff")}
        className={roundTop}
      >
        {audible ? (
          <Icon name="volume" className="h-5 w-5" />
        ) : (
          <Icon name="volumeOff" className="h-5 w-5" />
        )}
      </button>
      {/* Phones: just a round "+" (the top bar was crowded, round 714); wider screens keep the words. */}
      <Link href="/reels/share" aria-label={t("media.reels.shareAClip")} title={t("media.reels.shareAClip")} className={`${roundTop} sm:hidden`}>
        <Icon name="plus" className="h-5 w-5" />
      </Link>
      <Link href="/reels/share" className="pointer-events-auto hidden shrink-0 rounded-[4px] bg-black/70 px-3 py-2 text-sm font-semibold leading-5 text-white hover:bg-black sm:block">
        {t("media.reels.shareButton")}
      </Link>
      </>)}
    </div>
    {query && !searchOpen && (
      <div className="pointer-events-auto flex max-w-full items-center gap-2 self-start rounded-[4px] bg-black py-1 pl-3 pr-1 text-sm text-white">
        <button type="button" onClick={() => setSearchOpen(true)} className="min-w-0 truncate text-left">
          {t("media.reels.searchResults", { q: query })}
        </button>
        <Link href={clearHref} aria-label={t("media.reels.searchClear")} className="shrink-0 rounded-[4px] p-1 text-white/80 hover:bg-white/15">
          <Icon name="close" className="h-4 w-4" />
        </Link>
      </div>
    )}
    </div>
  );

  if (!items.length) {
    return (
      <div className="relative flex h-above-dock flex-col items-center justify-center gap-3 bg-neutral-950 px-6 text-center text-white">
        {topBar}
        {query ? (<>
          <p className="text-lg font-bold">{t("media.reels.searchNone", { q: query })}</p>
          <p className="text-sm text-white/70">{t("media.reels.searchNoneBody")}</p>
          <Link href={clearHref} className="btn btn-md btn-primary">{t("media.reels.searchBack")}</Link>
        </>) : (<>
        <p className="text-lg font-bold">{t("media.reels.noneTitle")}</p>
        <p className="text-sm text-white/70">{t("media.reels.noneBody")}</p>
        <Link href="/reels/share" className="btn btn-md btn-primary">{t("media.reels.shareAClip")}</Link>
        </>)}
      </div>
    );
  }

  return (
    <div className="relative bg-neutral-950">
      {topBar}
      <div
        ref={box}
        tabIndex={0}
        aria-label={t("media.reels.feedAria")}
        className="h-above-dock snap-y snap-mandatory overflow-y-scroll overscroll-contain outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/70 [scrollbar-width:none]"
      >
        {items.map((r, i) => (
          // The slot is keyed by its place and the clip inside by its id (round 803). The first clips are
          // swapped for a reordered batch about a second after load when this device has watched some of
          // them; keyed by clip id, the slots themselves moved (a clip went from third to first), which
          // browsers count as the whole screen jumping (layout shift 0.34 on every such load). Now the
          // slots stay put and only their contents change.
          <div key={i} data-index={i} className="h-full snap-start snap-always">
            <ReelItem
              key={r.clipId}
              reel={r}
              likedAtLoad={likedAtLoad.has(r.clipId)}
              active={ready && shown && i === active}
              hostname={hostname}
              signedIn={signedIn}
              liked={likedIds.has(r.clipId)}
              saved={savedIds.has(r.clipId)}
              frameRef={ready && i === active ? listenToYouTube : undefined}
              sound={sound}
              soundPress={soundPress}
              onEnded={() => (i + 1 < items.length && !menuOpen() ? goTo(i + 1) : undefined)}
              near={Math.abs(i - active) <= 1}
              soundHint={soundPref && (!activated || (silent && i === active))}
              nextHint={hint && i === 0 && items.length > 1}
              onSoundHint={() => {
                setActivated(true);
                setSoundPress((n) => n + 1);
                box.current?.focus({ preventScroll: true }); // the button goes away: keep the keyboard on the clips
              }}
              onNextHint={() => {
                goTo(1);
                box.current?.focus({ preventScroll: true });
              }}
              onLike={(on) => {
                pressedLikes.current.set(r.clipId, on);
                setLikedIds((cur) => withOwnPresses([...cur], new Map([[r.clipId, on]])));
              }}
              onSave={(on) => {
                pressedSaves.current.set(r.clipId, on);
                setSavedIds((cur) => withOwnPresses([...cur], new Map([[r.clipId, on]])));
              }}
              onSettled={(kind, shown) => {
                const pressed = kind === "like" ? pressedLikes.current : pressedSaves.current;
                if (pressed.get(r.clipId) === shown) pressed.delete(r.clipId); // else a newer tap is still on its way
              }}
            />
          </div>
        )).concat(
          // The card after the last clip (round 1625): it counts as a place of its own, so the last clip stops playing when
          // you reach it and the arrows go there. While more clips are on their way it says so, or offers to try again. Its
          // key is the next clip's place, so that clip appears right where you're waiting.
          <div key={items.length} data-index={items.length} className="flex h-full snap-start snap-always flex-col items-center justify-center gap-2 px-6 text-center text-white">
            {hasMore ? (loadFailed ? (
              <button type="button" onClick={() => void more()} className="btn btn-md btn-primary">{t("browse.tryAgain")}</button>
            ) : (
              <p role="status" className="text-sm text-white/70">{t("ui.loading.clip")}</p>
            )) : (<>
            <p className="text-lg font-bold">{t(query ? "media.reels.searchEnd" : "media.reels.caughtUp")}</p>
            <p className="text-sm text-white/70">{t("media.reels.caughtUpBody")}</p>
            <Link href={query ? clearHref : "/reels/share"} className="btn btn-sm btn-primary mt-2">{t(query ? "media.reels.searchBack" : "media.reels.shareAClip")}</Link>
            </>)}
          </div>,
        )}
      </div>
      {/* Says which clip you moved to, for screen readers (the buttons and arrow keys move the picture, not the focus). */}
      <p className="sr-only" aria-live="polite">{moved && current ? (current.lunar ? lunarComboTitle(t, current.lunar) : current.title || t("media.reels.untitled")) : ""}</p>

      {/* Desktop: previous / next buttons beside the clip. */}
      <div className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-2 md:flex">
        <button type="button" onClick={() => goTo(Math.max(0, active - 1))} aria-disabled={active === 0} aria-label={t("media.reels.prev")} className="rounded-[4px] bg-black/70 p-2.5 text-white hover:bg-black aria-disabled:opacity-30">
          <Icon name="chevronUp" className="h-5 w-5" />
        </button>
        <button type="button" onClick={() => goTo(active + 1)} aria-disabled={active >= items.length} aria-label={t("media.reels.next")} className="rounded-[4px] bg-black/70 p-2.5 text-white hover:bg-black aria-disabled:opacity-30">
          <Icon name="chevronDown" className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
