// The built-in part of a matchup page (round 1261): what Smashy's curated guide library already says about the
// pair, from both sides. Each video and part opens YouTube at its moment. No ratings or verdicts.
import Icon from "@/components/ui/Icon";
import GuideChapters from "@/components/GuideChapters";
import Hint from "@/components/ui/Hint";
import MoreSummary from "@/components/hub/MoreSummary";
import NewTab from "@/components/ui/NewTab";
import { clockTime, youtubeAt } from "@/lib/essentials";
import type { GuideVideo } from "@/lib/ultimateGuides.data";
import { GUIDE_VIDEO_YEARS } from "@/lib/guideVideoYears.data";
import type { MatchupSources } from "@/lib/matchupSources";
import type { MessageKey, Values } from "@/lib/i18n/core";

/** Parts shown before "Show N more" (round 1625): with their summaries, Fox vs Falco's 20 were six phone screens. */
const PARTS_PREVIEW = 6;

type TFn = (key: MessageKey, values?: Values) => string;

function Videos({ title, videos, t }: { title: string; videos: GuideVideo[]; t: TFn }) {
  if (!videos.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-bold">{title}</h3>
      <ul className="flex flex-col divide-y divide-line">
        {videos.map((v) => (
          <li key={v.id} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
            <a href={youtubeAt(v.id)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">
              {v.title}&nbsp;<Icon name="external" /><NewTab />
            </a>
            <span className="text-meta text-muted">
              {t("media.char.videoBy", { channel: v.channel })}
              {GUIDE_VIDEO_YEARS[v.id] && <> · {GUIDE_VIDEO_YEARS[v.id]}</>}
            </span>
            {v.items.length > 0 && <GuideChapters video={v} label={t("media.char.videoChapters")} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function MatchupLibrary({ s, a, b, t }: { s: MatchupSources; a: string; b: string; t: TFn }) {
  // Chapters first, then summaries; within each, grouped by video in the order found.
  const moments = [...s.moments].sort((x, y) => Number(!!x.note) - Number(!!y.note));
  const shown = moments.length > PARTS_PREVIEW + 2 ? moments.slice(0, PARTS_PREVIEW) : moments;
  const rest = moments.slice(shown.length);
  const part = (m: (typeof moments)[number]) => (
    <li key={`${m.video.id}@${m.at}`} className="flex flex-col">
      <a href={youtubeAt(m.video.id, m.at)} target="_blank" rel="noopener noreferrer" className="flex gap-2 py-0.5 hover:underline">
        <span className="w-12 shrink-0 text-right tabular-nums text-muted">{clockTime(m.at)}</span>
        <span className="min-w-0">
          <span className="font-semibold">{m.label}</span>
          <span className="text-muted"> · {m.video.title} ({m.video.channel})</span>
        </span>
        <NewTab />
      </a>
      {m.note && <p className="ml-14 text-muted">{m.note}</p>}
    </li>
  );
  return (
    <section aria-labelledby="library" className="card flex flex-col gap-4 p-4">
      <h2 id="library" className="flex items-center gap-2 font-bold">{t("media.mu.lib.title")}<Hint>{t("media.mu.lib.body")}</Hint></h2>
      <Videos title={t("media.mu.lib.guides", { a, b })} videos={s.guides} t={t} />
      <Videos title={t("media.mu.lib.otherSide", { name: b })} videos={s.otherSide} t={t} />
      {moments.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">{t("media.mu.lib.moments", { n: moments.length })}</h3>
          <ul className="flex flex-col gap-2 text-sm">{shown.map(part)}</ul>
          {rest.length > 0 && (
            <details className="group">
              <MoreSummary more={t("common.showMore", { n: rest.length })} fewer={t("media.showFewer")} />
              <ul className="mt-1 flex flex-col gap-2 text-sm">{rest.map(part)}</ul>
            </details>
          )}
          {moments.some((m) => m.note) && <p className="text-meta text-muted">{t("media.mu.lib.notesCredit")}</p>}
        </div>
      )}
      {s.links.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">{t("media.mu.lib.links")}</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {s.links.map(({ link }) => (
              <li key={link.url}>
                <a href={link.url} target="_blank" rel="noopener noreferrer" className="link">
                  {link.title}{link.by ? ` (${link.by})` : ""}&nbsp;<Icon name="external" /><NewTab />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Videos title={t("media.mu.lib.beating", { name: b })} videos={s.beating} t={t} />
    </section>
  );
}
