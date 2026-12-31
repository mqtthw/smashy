// One move's page (round 1689): the hitbox viewer, its frames, every hitbox's numbers, what it throws out, and from what
// percent it knocks each character down.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import Knockdown from "@/components/frames/Knockdown";
import MoveViewer from "@/components/frames/MoveViewer";
import Hint from "@/components/ui/Hint";
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { characterName } from "@/lib/characters";
import { elementKey, findHitColor, GRAB_ELEMENT, hitSpans, knockHits, moveHref, moveName, spanText, type FrameMove, type HitBox } from "@/lib/frameData";
import { findMove, FRAME_STATS, frameMoves, framePictures, hasFrameData, pictureUrl } from "@/lib/frameDataFiles";
import { moveFacts } from "@/lib/frameFacts";
import { hitlag, shieldstun } from "@/lib/frameMath";
import { en } from "@/lib/i18n/en";
import { getT } from "@/lib/i18n/server";
import { T } from "@/lib/i18n/client";
import { pageMeta } from "@/lib/siteMeta";

type Props = PageProps<"/frame-data/[character]/[move]">;
type TFn = Awaited<ReturnType<typeof getT>>;

async function load(params: Props["params"]) {
  const { character, move } = await params;
  const name = hasFrameData(character) ? characterName("melee", character) : null;
  if (!name) return null;
  const moves = await frameMoves(character);
  const m = findMove(moves, move);
  return m ? { character, name, moves, m } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const got = await load(params);
  if (!got) return { title: "Not found" };
  const move = moveName((k) => (en as Record<string, string>)[k] ?? k, got.m);
  const span = hitSpans(got.m)[0];
  return pageMeta(`${got.name} ${move} frame data (Melee)`, `${got.name}'s ${move} in Super Smash Bros. Melee${span ? `: hits on frame ${span[0]}` : ""}. Hitboxes frame by frame, damage, knockback, shield stun, and when it beats crouch cancel.`);
}

/** Every number that isn't about one hitbox. */
function Facts({ t, m }: { t: TFn; m: FrameMove }) {
  return <dl className="fr-facts">{moveFacts(t, m).map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.text}{f.more && <span className="text-meta text-muted"> {f.more}</span>}{f.hint && <> <Hint>{f.hint}</Hint></>}</dd></div>)}</dl>;
}

/** `levels`: the rows are one projectile's strengths, weakest first, not boxes out together. */
function BoxTable({ t, title, rows, color, levels }: { t: TFn; title: React.ReactNode; rows: readonly HitBox[]; color?: string; levels?: boolean }) {
  const grab = rows.every((b) => b[6] === GRAB_ELEMENT);
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="flex items-center gap-2 text-sm font-bold">{color && <span aria-hidden="true" className="fr-dot" style={{ background: color }} />}{title}</h3>
      {grab ? <p className="text-sm text-muted">{t("frames.el.grab")}</p> : (
        <div className="fr-wide">
          <table className="grid-table fr-table">
            <thead><tr>{(["box", "damage", "angle", "base", "growth", "set", "effect", "shield", "hitlag"] as const).map((k) => <th key={k} scope="col">{k === "box" && levels ? "#" : t(`frames.${k}`)}</th>)}</tr></thead>
            <tbody>
              {rows.map(([id, damage, angle, growth, set, base, element, only], i) => {
                const [lag, low] = [hitlag(damage, element), hitlag(damage, element, true)];
                return (
                  <tr key={i}>
                    <th scope="row">{levels ? i + 1 : id}{only ? <span className="block text-meta font-normal text-muted">{t(only === 1 ? "frames.onlyGround" : "frames.onlyAir")}</span> : null}</th>
                    <td>{damage}%</td><td>{angle}</td><td>{base}</td><td>{growth}</td><td>{set || "–"}</td><td>{t(elementKey(element))}</td>
                    <td>{shieldstun(damage)}</td><td>{lag}{low !== lag && <span className="text-meta text-muted"> ({t("frames.crouched", { n: low })})</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const at = (t: TFn, a: number, b: number) => t(a === b ? "frames.frameAt" : "frames.framesAt", { a: spanText([a, b]) });

/** Charge Shot's eight strengths make one table, not eight. */
function shots(pr: NonNullable<FrameMove["pr"]>) {
  const groups: (typeof pr)[] = [];
  for (const p of pr) {
    const last = groups.at(-1);
    if (last && last[0].n === p.n && !p.v && !last[0].v && p.b.length === 1 && last[0].b.length === 1) last.push(p);
    else groups.push([p]);
  }
  return groups;
}

async function Move({ params }: Pick<Props, "params">) {
  const got = await load(params);
  if (!got) notFound();
  const { character, name, moves, m } = got;
  const [t, pictures] = await Promise.all([getT(), framePictures(character)]);
  const src = pictureUrl(character, pictures, m.k);
  const move = moveName(t, m);
  const hits = knockHits(t, m);
  const others = moves.filter((x) => x.s === m.s && x.k !== m.k);
  return (
    <>
      <PageHeader
        back={<Link href={`/frame-data/${character}`} className="self-start py-0.5 text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {t("frames.allMoves", { name })}</Link>}
        title={<span className="inline-flex items-center gap-3"><CharacterIcon game="melee" character={character} size={32} /><span>{name}: {move}</span></span>}
      />
      <div className="fr-top">
        {src && <MoveViewer src={src} move={m} name={`${name}: ${move}`} file={`${character}-${m.k}`} />}
        <section aria-labelledby="numbers" className="card flex flex-col gap-3 p-4">
          <h2 id="numbers" className="font-bold">{t("frames.numbers")}</h2>
          <Facts t={t} m={m} />
        </section>
      </div>
      {(m.h || m.th || m.pr) && (
        <section aria-labelledby="boxes" className="card flex flex-col gap-4 p-4">
          <h2 id="boxes" className="flex items-center gap-2 font-bold">{t("frames.boxes")} <Hint>{t("frames.boxesHint")}</Hint></h2>
          {m.h?.map((w, i) => (
            <BoxTable key={i} t={t} color={findHitColor(m, w)} rows={w.x0} title={w.p ? t("frames.fromHold", { a: at(t, w.a - w.p[1] + 1, w.b - w.p[1] + 1) }) : at(t, w.a, w.b)} />
          ))}
          {m.th && <BoxTable t={t} title={t("frames.throwOnly")} rows={[[0, m.th[0], m.th[1], m.th[2], m.th[3], m.th[4], m.th[5], 0]]} />}
          {m.pr && (
            <>
              <h3 className="font-bold">{t("frames.shots")}{m.pa && <span className="text-meta font-normal text-muted"> · {t("frames.shotOut", { n: m.pa.join(", ") })}</span>}</h3>
              {shots(m.pr).map((g, i) => <BoxTable key={i} t={t} title={<>{g[0].n}{g[0].v && <span className="text-meta font-normal text-muted"> {t("frames.shotVaries")}</span>}</>} rows={g.flatMap((p) => p.b.map((b) => [...b, 0] as HitBox))} levels={g.length > 1} />)}
            </>
          )}
        </section>
      )}
      {hits.length > 0 && <Knockdown hits={hits} weights={Object.fromEntries(Object.entries(FRAME_STATS).map(([k, s]) => [k, s.weight]))} />}
      <nav aria-label={t("frames.others")} className="flex flex-col gap-2">
        <h2 className="font-bold">{t(`frames.s.${m.s}`)}</h2>
        <div className="flex flex-wrap gap-2">
          {others.map((x) => <Link key={x.k} href={moveHref(character, x.k)} prefetch={false} className="chip">{moveName(t, x)}</Link>)}
        </div>
      </nav>
    </>
  );
}

export default function MovePage({ params }: Props) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <Suspense fallback={<><h1 className="sr-only"><T k="frames.title" /></h1><CardListSkeleton /></>}>
        <Move params={params} />
      </Suspense>
    </section>
  );
}
