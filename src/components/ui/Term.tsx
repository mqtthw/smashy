// A Smash word with its meaning one hover away (round 1304, docs/ui-ux-overhaul-plan.md: pages say less,
// and a word a newcomer may not know explains itself instead of the page explaining it). The meaning is the
// glossary's own one line (src/lib/glossary.ts), so it is the same in every place and in all four languages.
// Takes the page's translator, so it works in any server component without loading phrases in the browser.
import Link from "next/link";
import type { ReactNode } from "react";
import { findTerm } from "@/lib/glossary";
import type { MessageKey } from "@/lib/i18n/core";
import Pop from "./Pop";

export default function Term({ id, t, children }: { id: string; t: (key: MessageKey) => string; children?: ReactNode }) {
  const term = findTerm(id);
  if (!term) return <>{children ?? id}</>;
  return (
    <Pop buttonClass="term" button={children ?? (term.label ? t(term.label) : term.term)}>
      <span>{t(term.key)}</span>
      <Link href={`/glossary#${id}`} className="pop-more">{t("ui.more.title")}</Link>
    </Pop>
  );
}
