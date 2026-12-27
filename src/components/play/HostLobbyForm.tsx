"use client";

import GameOptions from "@/components/GameOptions";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { hostLobby, type HostState } from "@/app/play/actions";
import { keepValuesOnSubmit } from "@/lib/forms";
import { GAMES, type GameKey } from "@/lib/games";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/base";
import { tryAction } from "./tryAction";
import { useNow } from "./useNow";

const input = "field";
// Placeholders are a phrase key, or an example code shown as it is.
const CONNECT: Record<GameKey, { label: MessageKey; placeholder: MessageKey | { code: string } }> = {
  melee: { label: "play.connect.melee", placeholder: { code: "ABCD#123" } },
  ultimate: { label: "play.connect.ultimate", placeholder: { code: "1ABC2 / 1234" } },
  pplus: { label: "play.connect.pplus", placeholder: "play.connect.roomCode" },
  smash64: { label: "play.connect.smash64", placeholder: "play.connect.roomOrCode" },
  brawl: { label: "play.connect.brawl", placeholder: "play.connect.hostCode" },
  smash4: { label: "play.connect.smash4", placeholder: "play.connect.roomOrCode" },
};

/**
 * `slippiCode`: the member's saved code, filled in for Melee (an arena or room code changes every time, so those
 * aren't). `hosting`: they already have an open lobby, so there's nothing to host until it closes: the whole form
 * used to be filled in before hearing that (round 1625). `showing`: the game the list is for (null: every game); a
 * lobby for another game isn't in it, so a link leads there.
 */
export default function HostLobbyForm({ defaultGame, defaultRegion, slippiCode = "", showing, hosting, serverNow }: { defaultGame: GameKey; defaultRegion: string; slippiCode?: string; showing: GameKey | null; hosting: { game: GameKey; closesAt: string } | null; serverNow: number }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const [game, setGame] = useState<GameKey>(defaultGame);
  const router = useRouter();
  const [state, action, pending] = useActionState<HostState, FormData>(async (prev, data) => {
    const res: HostState = await tryAction(() => hostLobby(prev, data), t("common.offline"));
    // Opened for another game: go to the list it's in.
    if (res.game && showing && res.game !== showing) router.push(`/play?room=${res.game}`);
    return res;
  }, {});
  const now = useNow(serverNow);
  const form = useRef<HTMLFormElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Collapse the form once the lobby is open.
  useEffect(() => {
    if (state.ok) setOpen(false); // eslint-disable-line react-hooks/set-state-in-effect -- close after the server confirms
  }, [state.ok]);

  // Focus follows: into the form when it opens, back to the button when it's canceled.
  // Only on a real change: effects run again when someone comes back to this page.
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    if (open) form.current?.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
    else opener.current?.focus({ preventScroll: true });
  }, [open]);

  const hint = CONNECT[game].placeholder;
  if (hosting && Date.parse(hosting.closesAt) > now) {
    if (!showing || hosting.game === showing) return null;
    return <Link href={`/play?room=${hosting.game}`} className="btn btn-md btn-outline self-start">{t("play.host.yours", { game: GAMES[hosting.game].short })}</Link>;
  }
  if (!open) {
    return (
      <button ref={opener} type="button" onClick={() => setOpen(true)} className="btn btn-md btn-outline self-start">
        {t("play.host.button")}
      </button>
    );
  }

  return (
    <form ref={form} action={action} onSubmit={keepValuesOnSubmit(action)} className="flex w-full flex-col gap-3 pt-1 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">{t("play.host.game")}</span>
          <select name="game" value={game} onChange={(e) => setGame(e.target.value as GameKey)} className={input}>
            <GameOptions />
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">{t("play.host.openFor")}</span>
          <select name="minutes" defaultValue="60" className={input}>
            <option value="30">{t("play.host.30min")}</option>
            <option value="60">{t("play.host.1h")}</option>
            <option value="120">{t("play.host.2h")}</option>
            <option value="180">{t("play.host.3h")}</option>
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("play.host.title")}</span>
        <input name="title" required minLength={3} maxLength={60} className={input} placeholder={t("play.host.titlePlaceholder")} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t(CONNECT[game].label)}</span>
        {/* key: a code typed for one game isn't kept for another. */}
        <input key={game} name="connect_info" defaultValue={game === "melee" ? slippiCode : ""} autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={40} className={`${input} font-mono`} placeholder={typeof hint === "string" ? t(hint) : hint.code} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">{t("play.host.type")}</span>
          <select name="mode" defaultValue="friendlies" className={input}>
            <option value="friendlies">{t("play.mode.friendlies")}</option>
            <option value="practice">{t("play.mode.practice")}</option>
            <option value="warmup">{t("play.mode.warmup")}</option>
            <option value="doubles">{t("play.mode.doubles")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">{t("play.host.skill")}</span>
          <select name="skill" defaultValue="any" className={input}>
            <option value="any">{t("play.host.allLevels")}</option>
            <option value="beginner">{t("play.skill.beginner")}</option>
            <option value="intermediate">{t("play.skill.intermediate")}</option>
            <option value="advanced">{t("play.skill.advanced")}</option>
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("play.host.region")}</span>
        <span className="text-xs text-muted">{t("play.host.regionHelp")}</span>
        <input name="region" required maxLength={40} defaultValue={defaultRegion} className={input} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("play.host.notes")} <span className="font-normal text-muted">{t("play.host.optional")}</span></span>
        <input name="notes" maxLength={200} className={input} placeholder={t("play.host.notesPlaceholder")} />
      </label>
      <p className="text-xs text-muted">{t("play.host.rules")}</p>
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn btn-md btn-ghost">{t("common.cancel")}</button>
        <button disabled={pending} className="btn btn-md btn-primary">
          {pending ? t("play.host.opening") : t("play.host.open")}
        </button>
      </div>
    </form>
  );
}
