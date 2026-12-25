"use client";

import Icon from "@/components/ui/Icon";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { hitSpark } from "@/lib/hitSpark";
import GameOptions from "@/components/GameOptions";
import type { GameKey } from "@/lib/games";
import { parseClipLink } from "@/lib/reelLinks";
import { shareClip, type ShareClipState } from "../actions";
import { answerOffline } from "@/lib/answerOffline";
import { useT } from "@/lib/i18n/client";

export default function ShareClipForm({ defaultGame }: { defaultGame: GameKey }) {
  const t = useT();
  const [state, action, pending] = useActionState<ShareClipState, FormData>(answerOffline(shareClip, () => ({ error: t("common.offline") })), {});
  const [link, setLink] = useState("");
  const [sent, setSent] = useState(""); // the link the last answer is about
  const [left, setLeft] = useState(false); // red only once they've left the box, not while still typing
  const [game, setGame] = useState<string>(defaultGame);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (state.ok) hitSpark(button.current, { big: true });
  }, [state.ok]);
  // Clear the link once it's shared (adjusting state while rendering, as React recommends).
  const [sharedAt, setSharedAt] = useState(state.ok);
  if (state.ok && state.ok !== sharedAt) {
    setSharedAt(state.ok);
    setLink("");
    setLeft(false);
  }
  // What the server said (already shared, too old, not a Smash clip…) stays under the link until the link changes.
  const refused = !pending && state.error && link === sent ? state.error : null;
  const parsed = link.trim() ? parseClipLink(link) : null;
  const hint = !link.trim()
    ? t("media.share.hint")
    : parsed
      ? <><Icon name="check" /> {t(parsed.platform === "youtube" ? "media.share.okYouTube" : "media.share.okTwitch")}</>
      : t(left ? "media.share.notALink" : "media.share.hint");
  const bad = !!refused || (left && !!link.trim() && !parsed);

  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Sent by hand (round 1625): sent the usual way, React empties the form after every answer, and the game went
        // back to the first one after an error.
        e.preventDefault();
        setSent(link);
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="form-panel"
    >
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("media.share.link")}</span>
        <input
          name="link"
          required
          inputMode="url"
          autoComplete="off"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onBlur={() => setLeft(true)}
          aria-invalid={bad || undefined}
          placeholder="https://clips.twitch.tv/…"
          className="field"
          aria-describedby="link-hint"
        />
        <span id="link-hint" aria-live="polite" className={bad ? "text-sm text-danger" : "text-xs text-muted"}>{refused ?? hint}</span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("media.share.game")}</span>
        <select name="game" value={game} onChange={(e) => setGame(e.target.value)} className="field">
          <GameOptions />
        </select>
      </label>
      <button ref={button} disabled={pending || !parsed} className="btn btn-md btn-primary self-start">
        {pending ? t("media.share.checking") : t("media.share.submit")}
      </button>
      {state.ok && !link && <p role="status" className="text-success">{t("media.share.thanks")}</p>}
    </form>
  );
}
