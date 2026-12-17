// Smash terms & tech (round 914): the words a newcomer hears, each with a plain one-line meaning and,
// where the community has posted one, a short looping clip of it from a real game. The list is
// src/lib/glossary.ts; the clips are ordinary Smashy posts (src/lib/clipCards.ts).
// Round 1182: the Melee terms link to the SmashWiki page each meaning was read from.
// Round 1183: and, where one teaches the term, to a community video (src/lib/glossaryVideos.ts).
// Round 1185: a term without a video can be shown in a real tournament game (components/GlossaryDemo.tsx).
// Round 1188: the Ultimate terms too (4 became 20), and five general ones.
// Round 1189: Brawl and Smash 4 get their own groups.
// Round 1190: Smash 64 gets its own group.
// Round 1186: or, for a property of a move, on the move's own hitboxes (components/GlossaryMove.tsx).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ClipCard from "@/components/ClipCard";
import GlossaryDemo from "@/components/GlossaryDemo";
import GlossaryMove from "@/components/GlossaryMove";
import GlossaryList from "@/components/GlossaryList";
import PageHeader from "@/components/ui/PageHeader";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { clipCaption } from "@/lib/clipCards";
import NewTab from "@/components/ui/NewTab";
import { GLOSSARY, TERM_IDS, wikiUrl } from "@/lib/glossary";
import { TERM_DEMOS } from "@/lib/glossaryDemos.data";
import { TERM_MOVES } from "@/lib/glossaryMoves";
import { TERM_VIDEOS, videoUrl } from "@/lib/glossaryVideos";
import { T } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";
import { getClipCards, type Post } from "@/lib/posts";
import { pageMeta } from "@/lib/siteMeta";
import { getUserId } from "@/lib/supabase/server";

export const metadata: Metadata = pageMeta(
  "Smash terms and tech: a glossary for new players",
  "What Smash players mean by wavedash, L-cancel, DI, SDI, powershield, edgehog, waveshine, wobbling and more: over 170 terms in plain words for Smash 64, Melee, Brawl, Smash 4 and Ultimate, the tech linked to its SmashWiki page.",
);

async function Terms() {
  const [t, userId] = await Promise.all([getT(), getUserId()]);
  // A slow or failing lookup only leaves the clips out; the words are the page.
  const clips = await getClipCards(TERM_IDS, userId).catch(() => new Map<string, Post>());
  // Round 1322: each term's row is built here and handed to the list, which has the search box.
  const groups = GLOSSARY.map((g) => ({
    id: g.id,
    title: t(g.title),
    terms: g.terms.map((term) => {
      const clip = clips.get(term.id);
      const video = TERM_VIDEOS[term.id];
      const demo = TERM_DEMOS[term.id];
      const move = TERM_MOVES[term.id];
      const name = term.label ? t(term.label) : term.term;
      const meaning = t(term.key);
      return {
        id: term.id,
        find: `${name} ${term.id} ${meaning}`.toLowerCase(),
        node: (
          <div key={term.id} id={term.id} className={`scroll-mt-16 py-3 last:pb-0 ${clip?.video ? "grid items-start gap-3 sm:grid-cols-[1fr_18rem]" : ""}`}>
            {/* The clip comes first on a phone (it's the quickest way to see what the word means) and sits beside
                the meaning on a wider screen. */}
            {clip?.video && (
              <div className="sm:order-2">
                <ClipCard
                  src={clip.video.url}
                  poster={clip.video.posterUrl}
                  width={clip.video.width}
                  height={clip.video.height}
                  caption={clipCaption(clip.body)}
                  by={t("people.new.videos.by", { name: clip.author.tag })}
                  href={`/post/${clip.id}`}
                  label={term.term}
                />
              </div>
            )}
            <div>
              <dt className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-lg font-bold text-brand">{name}</span>
                {/* The term's hashtag: how a clip gets attached to it. */}
                {g.id !== "smashy" && <span className="text-meta text-muted">#{term.id}</span>}
              </dt>
              <dd className="text-sm">{meaning}</dd>
              {(term.wiki || video) && (
                <dd className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-meta">
                  {term.wiki && <a href={wikiUrl(term.wiki)} target="_blank" rel="noopener noreferrer" className="link whitespace-nowrap">SmashWiki ↗︎<NewTab /></a>}
                  {video && (
                    <a href={videoUrl(video)} target="_blank" rel="noopener noreferrer" className="link">{video.id ? "▶ " : ""}{t(video.id ? "people.gl.video" : "people.gl.guide", { title: video.title, by: video.by })} ↗︎<NewTab /></a>
                  )}
                </dd>
              )}
              {demo && <dd><GlossaryDemo demo={demo} label={term.term} /></dd>}
              {move && <dd><GlossaryMove move={move} /></dd>}
            </div>
          </div>
        ),
      };
    }),
  }));
  return (
    <>
      <GlossaryList groups={groups} navLabel={t("people.gl.title")} placeholder={t("people.gl.search")} noMatch={t("people.gl.noMatch", { q: "{q}" })} />
      <p className="text-sm text-muted">{t("people.gl.add")}</p>
      <p className="text-meta text-muted">{t("people.gl.wikiCredit")}</p>
    </>
  );
}

export default function GlossaryPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <PageHeader
        back={<Link href="/new" className="text-sm text-muted hover:text-foreground"><T k="people.gl.back" /></Link>}
        title={<T k="people.gl.title" />}
        hint={<T k="people.gl.intro" />}
      />
      <Suspense fallback={<CardListSkeleton count={4} label="Loading…" />}>
        <Terms />
      </Suspense>
    </section>
  );
}
