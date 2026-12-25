"use client";
// Joining, one question at a time (round 1628): the tag makes the account, then what they play, their birthday and
// where they are. Their card is on top and fills in with each answer.
import { useActionState, useEffect, useRef, useState } from "react";
import BirthdateFields from "@/components/BirthdateFields";
import GameBadge from "@/components/GameBadge";
import MainBadge from "@/components/MainBadge";
import RegionSelect from "@/components/RegionSelect";
import Avatar from "@/components/ui/Avatar";
import Icon from "@/components/ui/Icon";
import { answerOffline } from "@/lib/answerOffline";
import { CHARACTERS, MAX_MAINS, type Main } from "@/lib/characters";
import { keepValuesOnSubmit } from "@/lib/forms";
import { GAMES, GAME_KEYS, type GameKey } from "@/lib/games";
import { suggestHandle } from "@/lib/handles";
import { hitSpark } from "@/lib/hitSpark";
import { useT } from "@/lib/i18n/client";
import { stockIconUrl } from "@/lib/mainBadge";
import { tagIdea } from "@/lib/tagIdeas";
import { WELCOME_TOTAL, stepNumber, type WelcomeStep } from "@/lib/welcomeSteps";
import { checkHandle, createProfile, handleForTag, saveArea, saveBirthday, saveGames, skipStep, switchAccount, type HandleCheck, type WelcomeState } from "./actions";

/** What they've said so far, drawn as the player card they'll have. Only a picture of the answers. */
export function SlotCard({ tag, handle, city, games = [], mains = [], land = false }: {
  tag: string; handle: string; city?: string | null; games?: GameKey[]; mains?: Main[]; land?: boolean;
}) {
  const t = useT();
  const card = useRef<HTMLDivElement>(null);
  // The last page: the card lands with a spark.
  useEffect(() => {
    if (land) hitSpark(card.current?.querySelector(".player-pic"), { big: true });
  }, [land]);
  return (
    <div ref={card} className="player-card" aria-hidden="true">
      <div className="player-top">
        {tag.trim() ? <Avatar name={tag} size="lg" className="player-pic" /> : <span className="player-pic player-pic-none"><Icon name="user" /></span>}
        <div className="player-id">
          <p className={`player-name ${tag.trim() ? "" : "text-muted"}`}>{tag.trim() || t("feed.welcome.yourname")}</p>
          <p className="truncate text-muted">@{handle || t("feed.welcome.yourname")}</p>
          {(city?.trim() || games.length > 0 || mains.length > 0) && (
            <p className="player-line">
              {city?.trim() && <span><Icon name="pin" /> {city.trim()}</span>}
              {games.length > 0 && <span className="flex flex-wrap gap-1.5">{games.map((g) => <GameBadge key={g} game={g} />)}</span>}
              {mains.length > 0 && <span className="flex gap-1">{mains.map((m) => <MainBadge key={`${m.game}-${m.character}`} main={m} size="md" />)}</span>}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** The question, with how far along they are. */
function StepHead({ step, title, note }: { step: WelcomeStep | "tag"; title: string; note?: string }) {
  const t = useT();
  const n = stepNumber(step);
  const heading = useRef<HTMLHeadingElement>(null);
  // Each step is a new page to a screen reader; the first keeps the cursor in the tag box.
  useEffect(() => {
    if (step !== "tag") heading.current?.focus({ preventScroll: true });
  }, [step]);
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        {Array.from({ length: WELCOME_TOTAL }, (_, i) => <span key={i} aria-hidden="true" className={`h-1.5 flex-1 -skew-x-12 ${i < n ? "bg-[var(--select)]" : "bg-[var(--plane-3)]"}`} />)}
        <span className="ml-2 text-meta text-muted tabular-nums">{t("feed.welcome.step", { n, total: WELCOME_TOTAL })}</span>
      </div>
      <h1 ref={heading} tabIndex={-1} style={{ outline: "none" }} className="text-2xl font-bold">{title}</h1>
      {note && <p className="text-muted">{note}</p>}
    </header>
  );
}

function Problem({ state }: { state: WelcomeState }) {
  const line = useRef<HTMLParagraphElement>(null);
  // Each new error comes into view (the page may be scrolled anywhere).
  useEffect(() => {
    if (state.error) line.current?.scrollIntoView({ block: "center" });
  }, [state]);
  return state.error ? <p ref={line} role="alert" className="text-sm text-danger">{state.error}</p> : null;
}

/** Continue, and Skip as a form of its own (it sends none of the answers). */
function StepButtons({ step, pending }: { step: WelcomeStep; pending: boolean }) {
  const t = useT();
  return (
    <div className="flex items-center gap-2">
      <button disabled={pending} aria-busy={pending} className="btn btn-lg btn-primary flex-1">{pending ? t("common.saving") : t("common.continue")}</button>
      <button type="submit" form="skip-step" disabled={pending} className="btn btn-lg btn-ghost">{t("feed.welcome.skip")}</button>
      <input type="hidden" form="skip-step" name="step" value={step} />
    </div>
  );
}
const SkipForm = () => <form id="skip-step" action={skipStep} hidden />;

export function TagStep({ needsInvite, inviteCode, suggestedTag, email }: { needsInvite: boolean; inviteCode: string; suggestedTag: string; email: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<WelcomeState, FormData>(answerOffline(createProfile, () => ({ error: t("common.offline") })), {});
  const [tag, setTag] = useState(suggestedTag);
  // The refusal they've already started fixing: it goes away as they type.
  const [seen, setSeen] = useState<WelcomeState | null>(null);
  // Worked out from the tag until they press Change and write their own.
  const [own, setOwn] = useState<string | null>(null);
  const [free, setFree] = useState<{ tag: string; handle: string } | null>(null);
  const [check, setCheck] = useState<(HandleCheck & { handle: string }) | null>(null);
  const handle = own ?? (free?.tag === tag ? free.handle : suggestHandle(tag));
  // Asks the server a moment after typing stops (one request per pause, not per key).
  useEffect(() => {
    if (own === null ? !tag.trim() : !/^[a-z0-9_]{3,20}$/.test(own)) return;
    let alive = true;
    const timer = setTimeout(() => {
      const asked = own === null
        ? handleForTag(tag).then((h) => { if (alive && h) setFree({ tag, handle: h }); })
        : checkHandle(own).then((r) => { if (alive) setCheck({ ...r, handle: own }); });
      asked.catch(() => {});
    }, 450);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [tag, own]);
  const shown = own !== null && check?.handle === own ? check : null;

  return (
    <>
      <form action={action} onSubmit={keepValuesOnSubmit(action)} onChange={() => setSeen(state)} className="form-panel form-new">
        <SlotCard tag={tag} handle={handle} />
        <StepHead step="tag" title={t("feed.welcome.tagTitle")} note={t("feed.welcome.tagNote")} />
        {needsInvite && (
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t("feed.welcome.invite")}</span>
            <span className="text-xs text-muted">{t("feed.welcome.inviteNote")}</span>
            <input name="invite" required maxLength={40} defaultValue={inviteCode} autoComplete="off" autoCapitalize="characters" className="field font-mono" placeholder="ABCD-1234" />
          </label>
        )}
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input
              name="tag"
              aria-label={t("feed.welcome.tag")}
              required
              maxLength={30}
              autoFocus
              autoComplete="nickname"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="go"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="field min-w-0 flex-1 text-lg font-semibold"
            />
            <button type="button" onClick={() => { setTag(tagIdea()); setSeen(state); }} className="btn btn-md btn-outline shrink-0">{t("feed.welcome.pick")}</button>
          </div>
          <input type="hidden" name="auto" value={own === null ? "1" : "0"} />
          {own === null ? (
            <p className="flex min-h-8 flex-wrap items-center gap-x-2 text-sm text-muted">
              <input type="hidden" name="handle" value={handle} />
              <span className="min-w-0 truncate">smashy.gg/u/{handle || t("feed.welcome.yourname")}</span>
              {tag.trim() && <button type="button" onClick={() => setOwn(handle)} className="link tap-over">{t("feed.welcome.change")}</button>}
            </p>
          ) : (
            <>
              <div className="flex items-center rounded-[3px] border border-[var(--field-edge)] bg-field pl-3 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
                <span className="text-muted">smashy.gg/u/</span>
                <input
                  name="handle"
                  aria-label={t("feed.welcome.handle")}
                  aria-describedby="handle-check"
                  autoFocus
                  required
                  minLength={3}
                  maxLength={20}
                  autoCapitalize="off"
                  autoComplete="off"
                  spellCheck={false}
                  value={own}
                  onChange={(e) => setOwn(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                  className="min-w-0 flex-1 bg-transparent py-2 pr-3 outline-none"
                />
              </div>
              {/* Holds its line so the form doesn't jump. */}
              <span id="handle-check" aria-live="polite" className="min-h-5 text-sm">
                {shown?.state === "free" && <span className="text-success"><Icon name="check" /> {t("feed.welcome.handleFree", { handle: own })}</span>}
                {shown?.state === "taken" && (
                  <span className="text-danger">
                    {t("feed.welcome.err.handleTaken")}
                    {shown.suggestion && <> <button type="button" onClick={() => setOwn(shown.suggestion!)} className="link">{t("feed.welcome.useHandle", { handle: shown.suggestion })}</button></>}
                  </span>
                )}
                {shown?.state === "invalid" && shown.problem && <span className="text-danger">{shown.problem}</span>}
              </span>
            </>
          )}
        </div>
        {seen !== state && <Problem state={state} />}
        <button disabled={pending} aria-busy={pending} className="btn btn-lg btn-primary">{pending ? t("common.saving") : t("feed.welcome.create")}</button>
      </form>
      {/* Someone who already plays here but came in another way would otherwise make a second account. */}
      <form action={switchAccount} className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {email && <span className="min-w-0 wrap-anywhere">{t("feed.welcome.signedInAs", { email })}</span>}
        <button className="link tap-over">{t("feed.welcome.switch")}</button>
      </form>
    </>
  );
}

type Me = { tag: string; handle: string; city: string | null; games: GameKey[]; mains: Main[] };

export function PlayStep({ me }: { me: Me }) {
  const t = useT();
  const [state, action, pending] = useActionState<WelcomeState, FormData>(answerOffline(saveGames, () => ({ error: t("common.offline") })), {});
  const [games, setGames] = useState<GameKey[]>(me.games);
  const [mains, setMains] = useState<Main[]>(me.mains);
  // A main counts while its game is on; switching the game back on returns it.
  const shown = mains.filter((m) => games.includes(m.game)).slice(0, MAX_MAINS);
  const full = shown.length >= MAX_MAINS;
  const has = (g: GameKey, c: string) => shown.some((m) => m.game === g && m.character === c);
  const toggle = (g: GameKey, c: string) => {
    if (has(g, c)) setMains((cur) => cur.filter((m) => !(m.game === g && m.character === c)));
    else if (!full) setMains([...shown, { game: g, character: c }]);
  };
  return (
    <>
      <form action={action} onSubmit={keepValuesOnSubmit(action)} className="form-panel form-new">
        <SlotCard {...me} games={games} mains={shown} />
        <StepHead step="play" title={t("feed.welcome.play")} note={t("feed.welcome.playNote", { n: MAX_MAINS })} />
        <input type="hidden" name="mains" value={JSON.stringify(shown)} />
        <div role="group" aria-label={t("feed.welcome.play")} className="flex flex-wrap gap-2">
          {GAME_KEYS.map((g) => (
            <label key={g} className="chip flex cursor-pointer items-center">
              <input type="checkbox" name="games" value={g} checked={games.includes(g)} onChange={() => setGames((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]))} className="sr-only" />
              {GAMES[g].short}
            </label>
          ))}
        </div>
        {GAME_KEYS.filter((g) => games.includes(g)).map((g) => (
          <section key={g} aria-label={GAMES[g].short} className="flex flex-col gap-2">
            {games.length > 1 && <h2 className="text-meta font-semibold text-muted">{GAMES[g].short}</h2>}
            <div className="cast-grid">
              {CHARACTERS[g].map((c) => {
                const icon = stockIconUrl({ game: g, character: c.key });
                const on = has(g, c.key);
                return (
                  <button key={c.key} type="button" aria-pressed={on} disabled={full && !on} aria-label={c.name} title={c.name} onClick={() => toggle(g, c.key)} className="cast-pick">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {icon ? <img src={icon} alt="" width={28} height={28} loading="lazy" /> : <span className="text-[0.6875rem] leading-tight font-semibold">{c.name}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <Problem state={state} />
        <StepButtons step="play" pending={pending} />
      </form>
      <SkipForm />
    </>
  );
}

export function BirthdayStep({ me, currentYear }: { me: Me; currentYear: number }) {
  const t = useT();
  const [state, action, pending] = useActionState<WelcomeState, FormData>(answerOffline(saveBirthday, () => ({ error: t("common.offline") })), {});
  return (
    <>
      <form action={action} onSubmit={keepValuesOnSubmit(action)} className="form-panel form-new">
        <SlotCard {...me} />
        <StepHead step="birthday" title={t("signin.birthday")} note={t("feed.welcome.birthdayNote")} />
        <BirthdateFields currentYear={currentYear} />
        <Problem state={state} />
        <StepButtons step="birthday" pending={pending} />
      </form>
      <SkipForm />
    </>
  );
}

export function AreaStep({ me, region, cities }: { me: Me; region: string; cities: string[] }) {
  const t = useT();
  const [state, action, pending] = useActionState<WelcomeState, FormData>(answerOffline(saveArea, () => ({ error: t("common.offline") })), {});
  const [city, setCity] = useState(me.city ?? "");
  return (
    <>
      <form action={action} onSubmit={keepValuesOnSubmit(action)} className="form-panel form-new">
        <SlotCard {...me} city={city} />
        <StepHead step="area" title={t("feed.welcome.where")} note={t("feed.welcome.areaNote")} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
          <RegionSelect defaultValue={region} className="field w-full" />
          {/* Suggestions only; people can type any city. */}
          <input name="home_city" list="cities" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} aria-label={t("feed.welcome.city")} placeholder={`${t("feed.welcome.city")} ${t("feed.welcome.optional")}`} className="field w-full" />
          <datalist id="cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <Problem state={state} />
        <StepButtons step="area" pending={pending} />
      </form>
      <SkipForm />
    </>
  );
}
