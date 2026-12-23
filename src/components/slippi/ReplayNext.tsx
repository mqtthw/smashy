"use client";
// "Where to look next" (round 1264): under the replay numbers, the lessons and trainers for each one, recent games
// against earlier ones, and the matchup page for each opponent character. Links, not verdicts.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import CharacterIcon from "@/components/CharacterIcon";
import AddGoalButton from "@/components/practice/AddGoalButton";
import { useT } from "@/lib/i18n/client";
import { direction, matchupLinks, STAT_PRACTICE, topicOf, trainerTitle, type Trend } from "@/lib/replayNext";
import type { ReplayTotals } from "@/lib/slippiStats";
import { num, pct } from "./ReplayParts";

const ARROW = { better: "triangleUp", worse: "triangleDown", same: null } as const;
const ARROW_CLASS = { better: "text-success", worse: "text-danger", same: "text-muted" } as const;

export default function ReplayNext({ totals, recent }: { totals: ReplayTotals; recent: Trend | null }) {
  const t = useT();
  const { main, links } = matchupLinks(totals);
  const show = (v: number | null, percent: boolean) => (percent ? pct(v) : num(v));
  return (
    <section aria-labelledby="replay-next" className="card flex flex-col gap-4 p-4">
      <div>
        <h2 id="replay-next" className="font-bold">{t("play.replays.next.title")}</h2>
        <p className="text-sm text-muted">{t("play.replays.next.body")}</p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-bold">
          {recent ? t("play.replays.next.trend", { n: recent.n }) : t("play.replays.next.practise")}
        </h3>
        {!recent && <p className="text-meta text-muted">{t("play.replays.next.trendNeed", { n: 40 })}</p>}
        <ul className="flex flex-col divide-y divide-line text-sm">
          {STAT_PRACTICE.map((s) => {
            const topic = topicOf(s.topic)!;
            const dir = recent ? direction(recent.recent[s.stat], recent.before[s.stat], s.higherIsBetter) : null;
            return (
              <li key={s.stat} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="flex flex-wrap items-baseline gap-2">
                  <span className="font-semibold">{t(s.label)}</span>
                  {recent ? (
                    <span className="tabular-nums text-muted">
                      {show(recent.before[s.stat], s.percent)} <Icon name="arrowRight" /> <span className="text-foreground">{show(recent.recent[s.stat], s.percent)}</span>
                      {dir && (
                        <span className={`ml-1 ${ARROW_CLASS[dir]}`} title={t(`play.replays.next.${dir}`)}>
                          {ARROW[dir] ? <Icon name={ARROW[dir]} /> : "≈"}<span className="sr-only"> {t(`play.replays.next.${dir}`)}</span>
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="tabular-nums text-muted">{show(totals[s.stat], s.percent)}</span>
                  )}
                </span>
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  <Link href={topic.href} className="link">{t("play.replays.next.lessons", { topic: t(topic.title) })}</Link>
                  {s.trainers.map((href) => (
                    <Link key={href} href={href} className="link">{t(trainerTitle(href)!)}</Link>
                  ))}
                  <AddGoalButton k="practice.link.statGoal" values={{ stat: t(s.label), value: show(recent ? recent.recent[s.stat] : totals[s.stat], s.percent) }} link={topic.href} className="link" />
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {links.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">{t("play.replays.next.matchups")}</h3>
          <p className="text-meta text-muted">
            {main ? t("play.replays.next.matchupsFrom", { name: totals.byCharacter[0].name }) : t("play.replays.next.matchupsAny")}
          </p>
          <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {links.map((l) => (
              <li key={l.key}>
                <Link href={l.href} className="flex items-center gap-2 card px-2 py-1.5 text-sm hover:bg-surface">
                  <CharacterIcon game="melee" character={l.key} size={22} />
                  <span className="min-w-0 flex-1 truncate">{t("media.vsName", { name: l.name })}</span>
                  <span className="text-meta text-muted">{t("play.replays.next.games", { n: l.games })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
