// One reason to make an account, for a guest who came from a search or ChatGPT for one page (round 1698). It sits right
// after the page's answer, once; signed-in pages never show it.
import Link from "next/link";
import type { MessageKey } from "@/lib/i18n/core";
import { signInPath } from "@/lib/returnTo";

export default function JoinReason({ why, next, t }: { /** The reason, in the visitor's language. */ why: string; /** Where joining takes them. */ next: string; t: (key: MessageKey) => string }) {
  return (
    <aside aria-label={t("browse.event.join")} className="card flex items-center gap-3 bg-surface px-4 py-3">
      <p className="min-w-0 flex-1 text-sm">{why}</p>
      <Link prefetch={false} href={signInPath(next)} className="btn btn-sm btn-primary shrink-0">{t("browse.event.join")}</Link>
    </aside>
  );
}
