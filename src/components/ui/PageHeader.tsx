// The top of a page, the same everywhere (round 1305, docs/ui-ux-overhaul-plan.md): a way back, the title,
// and at most one main action on the right. No sentence under the title: what used to be said there goes in
// `hint`, behind a small "?" beside the title.
import type { ReactNode } from "react";
import TitleHint from "./TitleHint";

export default function PageHeader({ title, back, hint, action }: { title: ReactNode; back?: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-1 pt-2">
      {back}
      {/* The action drops under the title when both don't fit (narrow screens, very large text), rather than breaking a
          word of the title or covering it. */}
      <div className={`flex flex-wrap items-center justify-between gap-2 ${action ? "page-head" : ""}`}>
        <TitleHint title={title} hint={hint} />
        {action && <span className="max-w-full shrink-0 [&_.btn]:max-w-full [&_.btn]:whitespace-normal">{action}</span>}
      </div>
    </header>
  );
}
