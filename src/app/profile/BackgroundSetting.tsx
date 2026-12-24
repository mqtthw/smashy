"use client";
// How the background looks (Matthew, 2026-12-23): its color, the turning shape, how it moves and how much is drawn. It
// changes as you tap. Kept in this browser only, so it works without an account.
import Hint from "@/components/ui/Hint";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/base";
import { ROOM_COLORS, ROOM_DEFAULT, ROOM_KEY, ROOM_SHAPES, applyRoom, readRoom, roomSpeed, writeRoom, type Room } from "@/lib/room";
import { SEASON_KEY } from "@/lib/season";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useStoredState } from "@/lib/useStoredState";

type Choice<V> = { value: V; label: MessageKey; className?: string };

const COLORS: Choice<Room["color"]>[] = [
  { value: "auto", label: "people.room.bySection" },
  ...ROOM_COLORS.map((value) => ({ value, label: `people.room.color.${value}` as MessageKey })),
];
const SHAPES: Choice<Room["shape"]>[] = [
  { value: "auto", label: "people.room.bySection" },
  ...ROOM_SHAPES.map((value) => ({ value, label: `people.room.shape.${value}` as MessageKey })),
];
const MOTIONS: Choice<Room["motion"]>[] = [
  { value: "on", label: "people.room.on" },
  { value: "slow", label: "people.room.slow" },
  { value: "off", label: "people.room.off" },
];

function Choices<V extends string>({ name, title, choices, value, pick, className = "", swatch = false }: {
  name: string; title: string; choices: Choice<V>[]; value: V; pick: (value: V) => void; className?: string; swatch?: boolean;
}) {
  const t = useT();
  return (
    <fieldset className={className}>
      <legend className="mb-2 font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <label key={c.value} className="chip font-semibold">
            <input type="radio" name={name} value={c.value} checked={value === c.value} onChange={() => pick(c.value)} className="sr-only" />
            {swatch && c.value !== "auto" && <span className="room-swatch" data-color={c.value} aria-hidden="true" />}
            {t(c.label)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function BackgroundSetting() {
  const t = useT();
  const [saved, setSaved] = useStoredState(ROOM_KEY, "");
  const [holidays, setHolidays] = useStoredState(SEASON_KEY, "");
  const lessMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // The shape is only drawn on wide screens, so smaller ones aren't asked about it.
  const wide = useMediaQuery("(min-width: 72rem)");
  const room = readRoom(saved);
  const set = (change: Partial<Room>) => {
    const next = { ...room, ...change };
    setSaved(writeRoom(next));
    applyRoom(next, document.documentElement);
  };
  const views: Choice<Room["view"]>[] = wide
    ? [{ value: "full", label: "people.room.view.full" }, { value: "grid", label: "people.room.view.grid" }, { value: "plain", label: "people.room.view.plain" }]
    : [{ value: "full", label: "people.room.view.gridShort" }, { value: "plain", label: "people.room.view.plain" }];
  const motion = room.motion === "auto" ? (roomSpeed("auto", lessMotion) ? "on" : "off") : room.motion;
  return (
    <section className="card flex flex-col gap-4 p-4">
      <h2 className="flex items-center gap-2 text-meta font-semibold uppercase tracking-wide text-muted">{t("people.room.title")}<Hint>{t("people.room.body")}</Hint></h2>
      <Choices name="room-color" title={t("people.room.color")} choices={COLORS} value={room.color} pick={(color) => set({ color })} swatch />
      {wide && <Choices name="room-shape" title={t("people.room.shape")} choices={SHAPES} value={room.shape} pick={(shape) => set({ shape })} />}
      <Choices name="room-motion" title={t("people.room.motion")} choices={MOTIONS} value={motion} pick={(value) => set({ motion: value })} />
      <Choices name="room-view" title={t("people.room.view")} choices={views} value={!wide && room.view === "grid" ? "full" : room.view} pick={(view) => set({ view })} />
      {writeRoom(room) !== writeRoom(ROOM_DEFAULT) && (
        <button type="button" onClick={() => set(ROOM_DEFAULT)} className="self-start py-2 text-sm font-semibold text-brand">{t("people.room.reset")}</button>
      )}
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-2">
          <label htmlFor="holiday-touches" className="cursor-pointer font-semibold">{t("people.room.holidays")}</label>
          <Hint>{t("people.room.holidaysBody")}</Hint>
        </span>
        <input id="holiday-touches" type="checkbox" role="switch" checked={holidays !== "off"} onChange={(e) => setHolidays(e.target.checked ? "on" : "off")} className="h-5 w-5" />
      </div>
    </section>
  );
}
