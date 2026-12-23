// The videos added to a set: the first plays here, the others are listed under it. Members can add
// one; whoever added a video (or a site admin) can remove it.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import EmbedPlayer from "@/components/highlights/EmbedPlayer";
import { toEmbed } from "@/lib/embeds";
import { isSiteAdmin } from "@/lib/scenes";
import { getSetVods, vodsAddedBy } from "@/lib/setVods";
import type { VodSource } from "@/lib/vods";
import { RemoveVod, VodForm } from "./VodForm";
import { getT } from "@/lib/i18n/server";
import NewTab from "@/components/ui/NewTab";
import LiveReportButton from "@/components/play/LiveReportButton";

export default async function SetVods({ source, setId, userId, className = "", fromSource = null }: { source: VodSource; setId: string; userId: string | null; className?: string; fromSource?: string | null }) {
  const vods = await getSetVods(source, setId).catch(() => []);
  // The VOD the tournament put on the set on start.gg (round 1072), first, unless a member already added the same link.
  const tournamentVod = fromSource && !vods.some((v) => v.url === fromSource) ? toEmbed(fromSource) : null;
  const [mine, admin] = await Promise.all([vodsAddedBy(vods.map((v) => v.id), userId), userId && vods.length ? isSiteAdmin(userId).catch(() => false) : Promise.resolve(false)]);
  const embeds = vods.map((v) => ({ v, embed: toEmbed(v.url) })).filter((x) => x.embed);
  if (!embeds.length && !tournamentVod && !userId) return null;
  const [first, ...rest] = tournamentVod ? [] : embeds;
  const listed = tournamentVod ? embeds : rest;
  const t = await getT();
  return (
    <section aria-labelledby={`vods-${setId}`} className={`flex flex-col gap-2 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={`vods-${setId}`} className="font-bold">{embeds.length || tournamentVod ? t("vods.ofThisSet") : t("vods.title")}</h2>
        <Link href="/vods" className="text-meta text-muted hover:text-foreground">{t("vods.all")} <Icon name="arrowRight" /></Link>
      </div>
      {tournamentVod && fromSource && (
        <div className="flex flex-col gap-1">
          <EmbedPlayer embed={tournamentVod} />
          <p className="text-meta text-muted">{t("vods.fromStartgg")}</p>
        </div>
      )}
      {first && (
        <div className="flex flex-col gap-1">
          <EmbedPlayer embed={first.embed!} />
          {/* Your own (or an admin): remove. Someone else's: report (round 719). */}
          {(mine.has(first.v.id) || admin) ? (
            <div className="flex justify-end">
              <RemoveVod id={first.v.id} />
            </div>
          ) : userId ? (
            <div className="flex justify-end">
              <LiveReportButton kind="vod" targetId={first.v.id} />
            </div>
          ) : null}
        </div>
      )}
      {listed.length > 0 && (
        <ul className="card divide-y divide-line">
          {listed.map(({ v, embed }) => (
            <li key={v.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <a href={v.url} target="_blank" rel="nofollow ugc noopener noreferrer" className="min-w-0 flex-1 truncate link">
                {embed!.provider}: {v.url.replace(/^https:\/\/(www\.)?/, "")}
              <NewTab /></a>
              {(mine.has(v.id) || admin) ? <RemoveVod id={v.id} /> : userId ? <LiveReportButton kind="vod" targetId={v.id} /> : null}
            </li>
          ))}
        </ul>
      )}
      {userId ? <VodForm source={source} setId={setId} /> : null}
    </section>
  );
}
