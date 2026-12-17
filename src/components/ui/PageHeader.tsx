// The top of a page, the same everywhere (round 1305, docs/ui-ux-overhaul-plan.md): a way back, the title,
// and at most one main action on the right. No sentence under the title: what used to be said there goes in
// `hint`, behind a small "?" beside the title.
import type { ReactNode } from "react";
import Hint from "./Hint";

export default function PageHeader({ title, back, hint, action }: { title: ReactNode; back?: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-1 pt-2">
      {back}
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 text-2xl font-bold">{title}</h1>
        {hint && <Hint>{hint}</Hint>}
        {action && <span className="ml-auto shrink-0">{action}</span>}
      </div>
    </header>
  );
}
