// start.gg didn't answer (round 1625): says so, with a button to ask again instead of a sentence and a dead end.
import type { MessageKey, Values } from "@/lib/i18n/core";

export default function StartggDown({ href, t }: { href: string; t: (key: MessageKey, values?: Values) => string }) {
  return (
    <div role="status" className="card flex flex-col items-start gap-3 p-4">
      <p className="text-sm text-muted">{t("people.startggDown")}</p>
      {/* A plain link, so pressing it loads the page again and asks start.gg afresh. */}
      <a href={href} className="btn btn-md btn-outline">{t("people.player.tryAgain")}</a>
    </div>
  );
}
