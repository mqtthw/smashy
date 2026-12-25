"use client";

import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { startTransition, useEffect, useRef, useState } from "react";
import { useDismiss } from "@/lib/useDismiss";
import { runAction } from "@/components/ui/Toaster";
import { getMySceneEmojis, toggleReaction } from "@/app/feed-actions";
import { ALL_REACTIONS, MAX_REACTIONS_PER_POST, QUICK_REACTIONS, type ReactionSummary, type SceneEmoji } from "@/lib/reactions";
import { useT } from "@/lib/i18n/client";
import SignInLink from "@/components/ui/SignInLink";
import { sendPress } from "./LikeButton";

function Glyph({ r, size = 18 }: { r: Pick<ReactionSummary, "key" | "scene">; size?: number }) {
  if (r.scene) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={r.scene.url} alt={`:${r.scene.name}:`} title={`:${r.scene.name}:`} width={size} height={size} className="inline-block object-contain" />;
  }
  return <span aria-hidden="true">{r.key}</span>;
}

type Update = { key: string; on: boolean; scene?: { name: string; url: string } | null };

/** The chips with one emoji added or taken back. */
export function withReaction(cur: ReactionSummary[], u: Update): ReactionSummary[] {
  if (u.on) {
    if (cur.some((r) => r.key === u.key)) return cur.map((r) => (r.key === u.key ? { ...r, count: r.count + 1, mine: true } : r));
    return [...cur, { key: u.key, count: 1, mine: true, scene: u.scene ?? null }];
  }
  return cur.flatMap((r) => (r.key !== u.key ? [r] : r.count > 1 ? [{ ...r, count: r.count - 1, mine: false }] : []));
}

/** The chips with one emoji as it was in `before`; the others keep what happened to them since. */
export function putBackReaction(cur: ReactionSummary[], key: string, before: ReactionSummary[]): ReactionSummary[] {
  const at = before.findIndex((r) => r.key === key);
  if (at < 0) return cur.filter((r) => r.key !== key);
  if (cur.some((r) => r.key === key)) return cur.map((r) => (r.key === key ? before[at] : r));
  return [...cur.slice(0, at), before[at], ...cur.slice(at)];
}

/** Discord-style reaction chips under a post, plus a picker. The heart (like) is separate. */
export default function ReactionBar({ postId, reactions, signedIn }: { postId: string; reactions: ReactionSummary[]; signedIn: boolean }) {
  const t = useT();
  // Reactions keep their own state (reacting doesn't reload the feed); new numbers from the page replace them.
  const [list, setList] = useState(reactions);
  const [seen, setSeen] = useState(reactions);
  if (seen !== reactions) {
    setSeen(reactions);
    setList(reactions);
  }
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sceneEmojis, setSceneEmojis] = useState<SceneEmoji[] | null>(null);
  const box = useDismiss(open, () => setOpen(false));
  const toggle = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const mineCount = list.filter((r) => r.mine).length;

  useEffect(() => {
    if (open && sceneEmojis === null) void getMySceneEmojis().then(setSceneEmojis, () => {}); // not reached: asked again the next time it opens
  }, [open, sceneEmojis]);

  const react = (key: string, on: boolean, scene?: { name: string; url: string } | null) => {
    if (on && mineCount >= MAX_REACTIONS_PER_POST && !list.find((r) => r.key === key)?.mine) {
      setError(t("feed.react.max", { n: MAX_REACTIONS_PER_POST }));
      return;
    }
    // The pressed emoji goes away with the picker: the keyboard goes back to its button, not to the top of the page.
    // (Safari doesn't focus a button that's clicked, so there it's the page itself.) A chip keeps its own focus.
    const focused = document.activeElement;
    if (picker.current && (focused === document.body || picker.current.contains(focused))) toggle.current?.focus({ preventScroll: true });
    setOpen(false);
    setError(null);
    const update = { key, on, scene };
    setList((cur) => withReaction(cur, update));
    startTransition(async () => {
      // A server "no" (e.g. not a member of that scene) shows under the reactions; no connection shows a notice.
      // Either way the chip goes back.
      const back = await sendPress(`react:${postId}:${key}`, list, withReaction(list, update), async () => {
        let refused = false;
        const ok = await runAction(async () => {
          const res = await toggleReaction(postId, key, on);
          if (res.error) {
            refused = true;
            setError(res.error);
          }
        });
        return ok && !refused;
      });
      if (back) setList((cur) => putBackReaction(cur, key, back));
    });
  };

  if (!signedIn && list.length === 0) return null;

  return (
    <div ref={box} className="relative mt-2 flex flex-wrap items-center gap-1.5">
      {list.map((r) =>
        signedIn ? (
          <button
            key={r.key}
            type="button"
            aria-pressed={r.mine}
            aria-label={t(r.mine ? "feed.react.chipMine" : "feed.react.chip", { emoji: r.scene ? `:${r.scene.name}:` : r.key, n: r.count })}
            onClick={() => react(r.key, !r.mine, r.scene)}
            className={`react-chip inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-sm ${r.mine ? "border-brand bg-brand/10 text-foreground" : "border-transparent bg-[rgb(168_178_240/0.13)] text-muted hover:bg-surface-2"}`}
          >
            <Glyph r={r} />
            <span className="font-mono text-meta tabular-nums">{r.count}</span>
          </button>
        ) : (
          <SignInLink key={r.key} className="inline-flex items-center gap-1 rounded-[3px] border border-transparent bg-[rgb(168_178_240/0.13)] px-2 py-0.5 text-sm text-muted">
            <Glyph r={r} />
            <span className="font-mono text-meta tabular-nums">{r.count}</span>
          </SignInLink>
        ),
      )}
      {signedIn && (
        <button
          ref={toggle}
          type="button"
          aria-label={t("feed.react.add")}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="react-chip inline-flex items-center rounded-[3px] border border-transparent bg-[rgb(168_178_240/0.13)] px-2 py-0.5 text-sm text-muted hover:bg-surface-2 hover:text-foreground"
        >
          <Icon name="smile" /><span aria-hidden="true" className="text-meta">+</span>
        </button>
      )}
      {error && <span className="text-meta text-danger">{error}</span>}

      {open && (
        <div ref={picker} role="dialog" aria-label={t("feed.react.pick")} className="menu-pop absolute top-full left-0 z-10 mt-1 w-72 pop-panel p-2">
          <div className="flex justify-between border-b border-line pb-2">
            {QUICK_REACTIONS.map((e) => (
              <button key={e} type="button" onClick={() => react(e, !list.find((r) => r.key === e)?.mine)} className="rounded-lg p-1 text-xl hover:bg-surface" aria-label={t("feed.react.react", { emoji: e })}>
                {e}
              </button>
            ))}
          </div>
          <div className="grid max-h-40 grid-cols-8 gap-0.5 overflow-y-auto pt-2">
            {ALL_REACTIONS.slice(QUICK_REACTIONS.length).map((e) => (
              <button key={e} type="button" onClick={() => react(e, !list.find((r) => r.key === e)?.mine)} className="rounded-md p-1 text-lg hover:bg-surface" aria-label={t("feed.react.react", { emoji: e })}>
                {e}
              </button>
            ))}
          </div>
          {sceneEmojis && sceneEmojis.length > 0 && (
            <div className="mt-2 border-t border-line pt-2">
              <p className="mb-1 text-meta text-muted">{t("feed.react.yourScenes")}</p>
              <div className="grid grid-cols-8 gap-0.5">
                {sceneEmojis.map((e) => {
                  const key = `scene:${e.id}`;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      title={`:${e.name}: · ${e.sceneName}`}
                      aria-label={t("feed.react.react", { emoji: `:${e.name}:` })}
                      onClick={() => react(key, !list.find((r) => r.key === key)?.mine, { name: e.name, url: e.url })}
                      className="flex items-center justify-center rounded-md p-1 hover:bg-surface"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={e.url} alt="" width={22} height={22} className="object-contain" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {sceneEmojis && sceneEmojis.length === 0 && (
            <p className="mt-2 border-t border-line pt-2 text-meta text-muted">
              <Link href="/scenes" className="link">{t("feed.react.joinScene")}</Link> {t("feed.react.toUse")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
