// One Melee character's frame data (round 1689): their speeds with where each ranks, then every move, by kind, each with
// its picture, its strip of frames and its main numbers. A move opens its own page.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import MoveCards from "@/components/frames/MoveCards";
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { characterName } from "@/lib/characters";
import { cardSheetUrl, FRAME_STATS, frameMoves, framePictures, hasFrameData, pictureUrl } from "@/lib/frameDataFiles";
import { STAT_ORDER } from "@/lib/frameData";
import { getT } from "@/lib/i18n/server";
import { T } from "@/lib/i18n/client";
import { pageMeta } from "@/lib/siteMeta";

export async function generateMetadata({ params }: PageProps<"/frame-data/[character]">): Promise<Metadata> {
  const { character } = await params;
  const name = hasFrameData(character) ? characterName("melee", character) : null;
  if (!name) return { title: "Not found" };
  return pageMeta(`${name} frame data (Melee): all moves and hitboxes`, `Every ${name} move in Super Smash Bros. Melee: startup, active frames, landing lag, damage and hitboxes frame by frame, read from the game's own files.`);
}

async function Character({ params }: Pick<PageProps<"/frame-data/[character]">, "params">) {
  const { character } = await params;
  const name = hasFrameData(character) ? characterName("melee", character) : null;
  if (!name) notFound();
  const [t, moves, pictures] = await Promise.all([getT(), frameMoves(character), framePictures(character)]);
  const mine = FRAME_STATS[character];
  const everyone = Object.values(FRAME_STATS);
  const urls = Object.fromEntries(moves.flatMap((m) => { const u = pictureUrl(character, pictures, m.k); return u ? [[m.k, u]] : []; }));
  return (
    <>
      <div className="fighter-head" data-game="melee">
        <span className="fighter-head-art"><CharacterIcon game="melee" character={character} size={64} /></span>
        <PageHeader
          back={<Link href="/frame-data" className="self-start py-0.5 text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {t("frames.title")}</Link>}
          title={name}
          hint={t("frames.intro")}
          action={<span className="flex flex-wrap gap-2">
            <Link href={`/frame-data/crouch-cancel?from=${character}`} className="btn btn-sm btn-outline">{t("frames.calc")}</Link>
            <Link href={`/games/melee/${character}`} className="btn btn-sm btn-outline">{t("frames.hub")}</Link>
          </span>}
        />
      </div>
      <details className="card fr-stats">
        <summary><h2>{t("frames.stats")}</h2></summary>
        <dl className="fighter-stats">
          {STAT_ORDER.map((k) => {
            const v = mine[k];
            if (typeof v === "boolean") return <div key={k} className="flex min-w-0 flex-col gap-1"><dt className="text-meta text-muted">{t(`frames.st.${k}`)}</dt><dd className="font-display text-2xl leading-none font-bold">{t(v ? "common.yes" : "common.no")}</dd></div>;
            // For the lags, fewer frames is the better end.
            const rank = 1 + everyone.filter((s) => (k === "squat" || k === "landing" ? Number(s[k]) < v : Number(s[k]) > v)).length;
            return (
              <div key={k} className="flex min-w-0 flex-col gap-1">
                <dt className="text-meta text-muted">{t(`frames.st.${k}`)}</dt>
                <dd className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-2xl leading-none font-bold tabular-nums">{Math.round(v * 1000) / 1000}</span>
                  <span className="text-meta text-muted">{t("media.char.st.rank", { n: rank, total: everyone.length })}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      </details>
      <MoveCards who={character} moves={moves} pictures={{ size: pictures.size, cells: pictures.cells, c: pictures.c }} sheet={cardSheetUrl(character, pictures)} urls={urls} />
    </>
  );
}

export default function CharacterFramesPage({ params }: PageProps<"/frame-data/[character]">) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <Suspense fallback={<><h1 className="sr-only"><T k="frames.title" /></h1><CardListSkeleton /></>}>
        <Character params={params} />
      </Suspense>
    </section>
  );
}
