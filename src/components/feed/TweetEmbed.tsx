"use client";

// A tweet linked in a post, as a Smashy-made card (round 622): who posted it, the words, the first photo
// or a video's picture, and the date. The whole card opens the tweet on X. No script from X runs here.
// While it loads, a grey placeholder; if X doesn't answer, the plain link card.
// Round 720: a tweet with a video has a play button. Pressing it swaps the card for X's own embedded
// tweet (an iframe), where the video plays without leaving Smashy. Nothing from X loads until that
// press, so the Feed stays as light as before. (X's video files can't be played directly: its video
// server refuses other sites.)
// Round 1015: pressing play now plays the video right where the picture was, at once: X's own video
// player (x.com/i/videos/tweet/ID, the player X uses for its video cards) with autoplay, inside the
// Smashy card. Before, the press loaded X's whole tweet widget, which needed a second press on X's own
// play button, never reported its height (so it showed a white strip and its own scrollbar) and looked
// like X, not Smashy.
import Icon from "@/components/ui/Icon";
import { useEffect, useRef, useState } from "react";
import EmbedPlayer from "@/components/highlights/EmbedPlayer";
import { Bone } from "@/components/ui/Skeleton";
import { useLang, useT } from "@/lib/i18n/client";
import { xVideoUrl, type TweetCard } from "@/lib/tweetCard";
import NewTab from "@/components/ui/NewTab";
import { usePageShown } from "@/lib/usePageShown";

export default function TweetEmbed({ id, href }: { id: string; href: string }) {
  const [tweet, setTweet] = useState<TweetCard | null | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  usePageShown(() => setPlaying(false)); // leaving the page stops the video (back to the card)
  const t = useT();
  const lang = useLang();

  // Asked for only when the card nears the screen: posts in the Feed's hidden game tabs and far down
  // the list don't each ask X (round 630).
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let live = true;
    const load = () =>
      fetch(`/api/tweet/${id}`)
        .then((r) => r.json() as Promise<{ tweet: TweetCard | null }>)
        .then((d) => live && setTweet(d.tweet ?? null))
        .catch(() => live && setTweet(null));
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        seen.disconnect();
        void load();
      }
    }, { rootMargin: "800px 0px" });
    seen.observe(el);
    return () => {
      live = false;
      seen.disconnect();
    };
  }, [id]);

  if (tweet === undefined) {
    return (
      <div ref={box} aria-hidden="true" className="flex flex-col gap-2 post-embed p-3">
        <div className="flex items-center gap-2">
          <Bone className="size-9 rounded-[4px]" />
          <Bone className="h-4 w-32" />
        </div>
        <Bone className="h-4 w-full" />
        <Bone className="h-4 w-2/3" />
      </div>
    );
  }
  if (!tweet) return <EmbedPlayer embed={{ kind: "link", provider: "X", href, host: "x.com" }} />;

  const date = tweet.createdAt ? new Date(tweet.createdAt) : null;
  const pic = tweet.picture;
  const dateText = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(lang, { month: "short", day: "numeric", year: "numeric" }) : "";
  const linkProps = { href, target: "_blank", rel: "nofollow ugc noopener noreferrer" } as const;
  const head = (
    <>
      <span className="flex items-center gap-2">
        {tweet.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={tweet.avatar} alt="" width={36} height={36} loading="lazy" className="size-9 shrink-0 rounded-[4px] bg-surface-2 object-cover" />
        ) : (
          <span className="size-9 shrink-0 rounded-[4px] bg-surface-2" />
        )}
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate font-bold">{tweet.name}</span>
          <span className="block truncate text-meta text-muted">@{tweet.handle}</span>
        </span>
        <span aria-hidden="true" className="shrink-0 text-lg font-bold text-muted">𝕏</span>
      </span>
      {tweet.text && <span className="mt-2 block whitespace-pre-line break-words text-sm">{tweet.text}</span>}
    </>
  );

  // A video: the card isn't one big link (a button can't sit inside a link). The picture is the play
  // button; the top and the bottom line still open the tweet on X.
  if (pic?.video) {
    return (
      <div className="post-embed p-3">
        <a {...linkProps} className="block rounded-lg hover:bg-surface">{head}</a>
        {playing ? (
          <XVideo id={tweet.id} width={pic.width} height={pic.height} title={t("media.hl.tweetBy", { name: tweet.name })} />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={t("media.hl.playVideo")} className="relative mt-2 block w-full overflow-hidden rounded-lg bg-surface-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pic.url} alt="" width={pic.width} height={pic.height} loading="lazy" decoding="async" className="max-h-[28rem] w-full object-cover" />
            <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-14 items-center justify-center rounded-[4px] bg-black/60 pl-1 text-2xl text-white"><Icon name="triangleRight" /></span>
            </span>
          </button>
        )}
        <a {...linkProps} className="mt-2 flex items-center justify-between gap-2 text-meta text-muted hover:text-foreground">
          <span>{dateText}</span>
          <span>{t("media.hl.watchOn", { provider: "X" })}&nbsp;<Icon name="external" /><NewTab /></span>
        </a>
      </div>
    );
  }

  return (
    <a {...linkProps} className="block post-embed p-3 hover:bg-surface">
      {head}
      {pic && (
        <span className="relative mt-2 block overflow-hidden rounded-lg bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pic.url} alt="" width={pic.width} height={pic.height} loading="lazy" decoding="async" className="max-h-[28rem] w-full object-cover" />
          {pic.video && (
            <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-14 items-center justify-center rounded-[4px] bg-black/60 pl-1 text-2xl text-white"><Icon name="triangleRight" /></span>
            </span>
          )}
        </span>
      )}
      <span className="mt-2 flex items-center justify-between gap-2 text-meta text-muted">
        <span>{dateText}</span>
        <span>{pic?.video ? <>{t("media.hl.watchOn", { provider: "X" })}&nbsp;<Icon name="external" /></> : <>{t("media.hl.open")}&nbsp;<Icon name="external" /></>}<NewTab /></span>
      </span>
    </a>
  );
}

/**
 * X's own video player for the tweet's video, started at once (the press on Smashy's ▶ counts as the
 * viewer asking for sound, so browsers let it play). The same shape as the picture it replaces: no
 * white edge, no scrollbar. A tall video gets black bars from X's player once it hits the height cap.
 */
function XVideo({ id, width, height, title }: { id: string; width: number; height: number; title: string }) {
  return (
    <iframe
      src={xVideoUrl(id)}
      title={title}
      allow="autoplay; fullscreen; picture-in-picture"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
      style={{ aspectRatio: `${width} / ${height}` }}
      className="mt-2 block max-h-[28rem] w-full rounded-lg bg-black"
    />
  );
}
