"use client";
// Pick the phone's bottom-bar tabs (round 1039, from a player in the Discord: "maybe add the feature to customize ur
// hotbar"). Up to five, with Profile always at the end; the bar changes as you tap. Kept in this browser only, so it
// works without an account. Phones only: bigger screens show every tab in the side bar.
import Hint from "@/components/ui/Hint";
import { DOCK_CHOICES, DOCK_DEFAULT, DOCK_KEY, DOCK_MAX, NAV_TABS, readDock, toggleDock } from "@/lib/navTabs";
import { useT } from "@/lib/i18n/client";
import { useStoredState } from "@/lib/useStoredState";

export default function DockSetting() {
  const t = useT();
  const [stored, setStored] = useStoredState(DOCK_KEY, "");
  const dock = readDock(stored || null);
  const isDefault = dock.join() === DOCK_DEFAULT.join();
  const choices = NAV_TABS.filter((tab) => DOCK_CHOICES.includes(tab.href));
  return (
    <section className="card flex flex-col gap-3 p-4 md:hidden">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 text-meta font-semibold uppercase tracking-wide text-muted">{t("people.dock.title")}<Hint>{t("people.dock.body", { max: DOCK_MAX })}</Hint></h2>
        <span className="text-meta tabular-nums text-muted">{dock.length}/{DOCK_MAX}</span>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {choices.map((tab) => {
          const on = dock.includes(tab.href);
          const full = !on && dock.length >= DOCK_MAX;
          return (
            <li key={tab.href}>
              <button
                type="button"
                aria-pressed={on}
                disabled={full || (on && dock.length === 1)}
                onClick={() => setStored(JSON.stringify(toggleDock(dock, tab.href)))}
                className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-semibold disabled:opacity-45 ${on ? "border-brand bg-brand/15 text-foreground" : "border-line text-muted"}`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0 fill-current">
                  <path d={tab.icon} fillRule="evenodd" />
                </svg>
                <span className="min-w-0 flex-1 truncate">{t(tab.label)}</span>
                <span aria-hidden="true">{on ? "✓" : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!isDefault && (
        <button type="button" onClick={() => setStored("")} className="self-start text-sm font-semibold text-brand">
          {t("people.dock.reset")}
        </button>
      )}
    </section>
  );
}
