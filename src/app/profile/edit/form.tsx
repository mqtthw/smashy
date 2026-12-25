"use client";

import Icon from "@/components/ui/Icon";
import { CHARACTERS, MAX_MAINS, type Main } from "@/lib/characters";
import { useActionState, useEffect, useRef, useState } from "react";
import { useLeaveGuard } from "./useLeaveGuard";
import { answerOffline } from "@/lib/answerOffline";
import { keepValuesOnSubmit } from "@/lib/forms";
import { GAMES, GAME_KEYS, type GameKey } from "@/lib/games";
import { updateProfile, type EditState } from "./actions";
import MainBadge from "@/components/MainBadge";
import { costumeIcons } from "@/lib/mainBadge";
import RegionSelect from "@/components/RegionSelect";
import { useT } from "@/lib/i18n/client";
import { SOCIALS, type SocialColumn } from "@/lib/socials";

const field = "field";

export default function EditProfileForm(props: {
  tag: string;
  handle: string;
  homeCity: string | null;
  bio: string | null;
  crew?: string | null;
  lfgDoubles?: boolean;
  region?: string | null;
  games: GameKey[];
  isProtected: boolean;
  isMinor: boolean;
  mains?: Main[];
  socials?: Partial<Record<SocialColumn, string | null>>;
}) {
  const t = useT();
  const [mains, setMains] = useState<Main[]>(props.mains ?? []);
  // Round 1659: wrapped, so a sign-in check or a connection that fails comes back as a line to show. Thrown, it replaced
  // the page with the error page, and what was typed here was gone.
  const [state, action, pending] = useActionState<EditState, FormData>(answerOffline(updateProfile, () => ({ error: t("common.offline") })), {});
  const [handle, setHandle] = useState(props.handle);
  const [bio, setBio] = useState(props.bio ?? "");
  const [games, setGames] = useState<GameKey[]>(props.games);
  // A main shows while its game is on. Switching a game off only hides its mains, so switching it back on returns them.
  const shown = mains.map((m, i) => ({ m, i })).filter(({ m }) => games.includes(m.game)).slice(0, MAX_MAINS);
  const form = useRef<HTMLFormElement>(null);
  const addMain = useRef<HTMLButtonElement>(null);
  useLeaveGuard(form, pending, t("people.edit.unsaved"));
  // "Getting started" links straight to a part of this page; it loads after the jump, so the jump is made again here.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id.startsWith("edit-")) return;
    const spot = document.getElementById(id);
    spot?.scrollIntoView({ block: "center" });
    spot?.querySelector<HTMLElement>("textarea, button")?.focus({ preventScroll: true });
  }, []);
  const withGame = (g: GameKey) => setGames((cur) => (cur.includes(g) ? cur : [...cur, g]));

  return (
    <form ref={form} action={action} onSubmit={keepValuesOnSubmit(action)} className="form-panel">
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("people.edit.tag")}</span>
        <input name="tag" required maxLength={30} defaultValue={props.tag} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("people.edit.handle")}</span>
        <span className="text-xs text-muted">{t("people.edit.handleHelp")}</span>
        <div className="flex items-center rounded-[3px] border border-[var(--field-edge)] bg-field pl-3 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
          <span className="text-muted">@</span>
          <input
            name="handle"
            required
            minLength={3}
            maxLength={20}
            value={handle}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
            className="min-w-0 flex-1 bg-transparent px-1 py-2 outline-none"
          />
        </div>
      </label>
      <label id="edit-bio" className="flex flex-col gap-1">
        <span className="font-semibold">{t("people.edit.bio")} <span className="font-normal text-muted">{t("people.edit.left", { n: 160 - bio.length })}</span></span>
        <textarea name="bio" maxLength={160} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className={field} placeholder={t("people.edit.bioPlaceholder")} />
        <span className="text-xs text-muted">{t("people.edit.bioHelp")}</span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("people.edit.where")}</span>
        <span className="text-xs text-muted">{t("people.edit.whereHelp")}</span>
        <RegionSelect defaultValue={props.region ?? "US-TX"} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("people.edit.city")} <span className="font-normal text-muted">{t("people.edit.optional")}</span></span>
        <input name="home_city" maxLength={60} defaultValue={props.homeCity ?? ""} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t("people.edit.crew")} <span className="font-normal text-muted">{t("people.edit.optional")}</span></span>
        <input name="crew" maxLength={40} defaultValue={props.crew ?? ""} className={field} placeholder={t("people.edit.crewPlaceholder")} />
      </label>
      {/* Folded by default so six boxes don't fill the screen; the closed row says which are set.
          Boxes inside a closed <details> are still sent with the form. */}
      <details className="card group">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
          <span className="font-semibold">{t("people.edit.socials")} <span className="font-normal text-muted">{t("people.edit.optional")}</span></span>
          <span className="ml-auto min-w-0 truncate text-sm text-muted">
            {SOCIALS.filter((s) => props.socials?.[s.column]).map((s) => s.label).join(", ") || t("people.edit.socialsNone")}
          </span>
          <Icon name="chevronDown" className="h-4 w-4 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="flex flex-col gap-2 border-t border-line px-3 pb-3 pt-2">
          {props.isMinor ? (
            <p className="text-sm text-muted">{t("people.edit.socialsAdults")}</p>
          ) : (
            <>
              <p className="text-xs text-muted">{t("people.edit.socialsHelp")}</p>
              {SOCIALS.map((s) => (
                <label key={s.key} className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                  <span className="text-sm">{s.label}</span>
                  <input name={s.column} maxLength={200} defaultValue={props.socials?.[s.column] ?? ""} className={`${field} w-full min-w-0`} placeholder={s.key === "slippi" ? "ABCD#123" : t("people.edit.socialPlaceholder")} autoComplete="off" autoCapitalize="off" spellCheck={false} />
                </label>
              ))}
            </>
          )}
        </div>
      </details>
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 font-semibold">{t("people.games")}</legend>
        <p className="-mt-1 text-meta text-muted">{t("people.edit.gamesHelp")}</p>
        <div className="flex flex-wrap gap-2">
          {GAME_KEYS.map((g) => (
            <label key={g} className="flex cursor-pointer items-center chip">
              <input
                type="checkbox"
                name="games"
                value={g}
                checked={games.includes(g)}
                onChange={() => setGames((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]))}
                className="sr-only"
              />
              {GAMES[g].short}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset id="edit-mains" className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 font-semibold">{t("people.edit.mains")} <span className="font-normal text-muted">{t("people.edit.upTo", { n: MAX_MAINS })}</span></legend>
        <input type="hidden" name="mains" value={JSON.stringify(shown.map(({ m }) => m))} />
        {shown.map(({ m, i }, n) => (
          <div key={i} className="flex items-center gap-1.5">
            <CostumePicker main={m} label={t("people.edit.mainCostume", { n: n + 1 })} onPick={(costume) => setMains((cur) => cur.map((x, j) => (j === i ? { game: x.game, character: x.character, ...(costume > 1 ? { costume } : {}) } : x)))} />
            {/* Side by side the two lists had room for two letters each on a 320px phone. */}
            <div className="flex min-w-0 flex-1 gap-1.5 max-[22rem]:flex-col">
            <select
              aria-label={t("people.edit.mainGame", { n: n + 1 })}
              value={m.game}
              onChange={(e) => {
                const game = e.target.value as GameKey;
                withGame(game);
                setMains((cur) => cur.map((x, j) => (j === i ? { game, character: CHARACTERS[game][0].key } : x)));
              }}
              className={`${field} min-w-0 flex-1 pl-2.5`}
            >
              {GAME_KEYS.map((g) => <option key={g} value={g}>{GAMES[g].short}</option>)}
            </select>
            <select
              aria-label={t("people.edit.mainCharacter", { n: n + 1 })}
              value={m.character}
              onChange={(e) => setMains((cur) => cur.map((x, j) => (j === i ? { game: x.game, character: e.target.value } : x)))}
              className={`${field} min-w-0 flex-1 pl-2.5`}
            >
              {CHARACTERS[m.game].map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
            </div>
            <button type="button" onClick={() => { setMains((cur) => cur.filter((_, j) => j !== i)); setTimeout(() => addMain.current?.focus({ preventScroll: true })); }} className="btn btn-md btn-ghost tap-over shrink-0 px-2.5" aria-label={t("people.edit.removeMain", { n: n + 1 })}><Icon name="close" /></button>
          </div>
        ))}
        {shown.length < MAX_MAINS && (
          <button
            ref={addMain}
            type="button"
            onClick={() => {
              // No game picked yet: a main picks one (it was a dead end, with no button at all).
              const game = games[0] ?? GAME_KEYS[0];
              withGame(game);
              setMains((cur) => [...cur, { game, character: CHARACTERS[game][0].key }]);
            }}
            className="btn btn-sm btn-outline self-start"
          >
            {t("people.edit.addMain")}
          </button>
        )}
      </fieldset>
      <label className="flex items-start gap-3 card p-3">
        <input type="checkbox" name="lfg_doubles" defaultChecked={props.lfgDoubles} className="mt-1" />
        <span className="flex flex-col gap-0.5">
          <span className="font-semibold">{t("people.edit.lfg")}</span>
          <span className="text-xs text-muted">{t("people.edit.lfgHelp")}</span>
        </span>
      </label>
      <label className="flex items-start gap-3 card p-3">
        <input type="checkbox" name="protected" defaultChecked={props.isProtected || props.isMinor} disabled={props.isMinor} className="mt-1" />
        <span className="flex flex-col gap-0.5">
          <span className="font-semibold">{t("people.edit.protect")}</span>
          <span className="text-xs text-muted">
            {t("people.edit.protectHelp")}
            {props.isMinor && ` ${t("people.edit.protectMinor")}`}
          </span>
        </span>
      </label>
      {props.isMinor && <input type="hidden" name="protected" value="on" />}
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <button disabled={pending} aria-busy={pending} className="btn btn-lg btn-primary">
        {pending ? t("common.saving") : t("common.save")}
      </button>
    </form>
  );
}

/**
 * The main's stock icon as a button (round 728, Paper King's idea): press it to see every costume's
 * icon and pick the one you play. A character with one icon, or none, just shows the badge.
 */
function CostumePicker({ main, label, onPick }: { main: Main; label: string; onPick: (costume: number) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  };
  // Opens on the costume in use; Escape or a tap elsewhere closes it.
  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  const icons = costumeIcons(main);
  if (icons.length < 2) return <span className="flex w-10 shrink-0 justify-center" aria-hidden="true"><MainBadge main={main} size="md" /></span>;
  const chosen = Math.min(main.costume ?? 1, icons.length);
  return (
    <span ref={wrap} className="relative shrink-0">
      <button ref={opener} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={label} title={label} className="flex h-10 w-10 items-center justify-center rounded-[3px] border border-[var(--field-edge)] bg-field hover:bg-surface">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={icons[chosen - 1]} src={icons[chosen - 1]} alt="" width={24} height={24} />
      </button>
      {open && (
        <span role="group" aria-label={label} className="menu-pop absolute left-0 top-11 z-20 grid w-max grid-cols-4 gap-1 pop-panel p-2">
          {icons.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-pressed={chosen === i + 1}
              aria-label={`${label}: ${i + 1}`}
              onClick={() => {
                onPick(i + 1);
                close();
              }}
              className={`flex h-10 w-10 items-center justify-center rounded-[3px] hover:bg-surface ${chosen === i + 1 ? "ring-2 ring-brand" : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" width={28} height={28} loading="lazy" />
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
