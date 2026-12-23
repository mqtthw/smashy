"use client";
// One row of controls above a list (round 1312, docs/ui-ux-overhaul-plan.md): what you change most on the
// left, and a "Filters" button that opens the rest underneath. Pages used to stack three or four rows of
// chips and pickers before their first item. The button shows how many filters are on, so a narrowed list
// never looks like the whole list.
import Icon from "@/components/ui/Icon";
import { useId, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

export default function Toolbar({ children, filters, active = 0, end, className = "" }: {
  /** The always-visible control(s), on the left. */
  children?: ReactNode;
  /** The pickers and chips behind "Filters". */
  filters: ReactNode;
  /** How many filters are narrowing the list right now. */
  active?: number;
  /** One more button on the right, after "Filters". */
  end?: ReactNode;
  className?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div className={`flex flex-col gap-3 border-b border-line px-4 py-2.5 ${className}`}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={panel} aria-pressed={active > 0} className="chip shrink-0">
          {t("ui.filters")}{active > 0 && <span className="tabular-nums"> · {active}</span>} <span aria-hidden="true" className={`inline-block transition-transform ${open ? "rotate-180" : ""}`}><Icon name="chevronDown" /></span>
        </button>
        {end}
      </div>
      <div id={panel} hidden={!open} className="flex flex-col gap-3 pb-1">{filters}</div>
    </div>
  );
}
