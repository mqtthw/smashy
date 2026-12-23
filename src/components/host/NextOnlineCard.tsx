// The next of Smashy's own online brackets, on the home page while it's taking sign-ups (round 1615). Nothing
// shows when there isn't one.
import Icon from "@/components/ui/Icon";
import IntentLink from "@/components/ui/IntentLink";
import GameBadge from "@/components/GameBadge";
import LocalTime from "@/components/ui/LocalTime";
import { getT } from "@/lib/i18n/server";
import { getNextOfficial } from "@/lib/onlineSeries";
import { SHOW_COUNT_FROM } from "@/lib/onlineSeriesPick";

export default async function NextOnlineCard({ className = "" }: { className?: string }) {
  const [next, t] = await Promise.all([getNextOfficial(), getT()]);
  if (!next) return null;
  return (
    <IntentLink href={`/host/${next.id}`} className={`hero-card flex flex-col gap-2 p-4 ${className}`}>
      <span className="relative text-meta font-bold">{t("event.ours.cardKicker")}</span>
      <span className="relative text-2xl leading-tight font-bold">{next.name}</span>
      <span className="relative flex flex-wrap items-center gap-2 text-sm [&_.badge]:bg-black/30 [&_.badge]:text-white">
        <GameBadge game={next.game} />
        <b><LocalTime iso={next.startsAt} style="dayDateTime" zone /></b>
        {next.entrants >= SHOW_COUNT_FROM && <span className="text-white/85">{t("event.screen.signedUp", { n: next.entrants })}</span>}
      </span>
      <span className="relative font-bold">{t("event.series.signUp")} <Icon name="arrowRight" /></span>
    </IntentLink>
  );
}
