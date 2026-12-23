// "Getting better at Melee" (round 1259, item 5 of docs/review-midlevel-melee-2026-12-09.md): the door for players
// who know the basics, next to "New to Smash?". It gathers what Smashy already has for improving (the lesson
// topics, the Arcade trainers, replay stats, character pages, a guide to read, Discussions and Play) and adds no
// advice of its own. A plain static page: no database reads.
import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import FighterGrid from "@/components/hub/FighterGrid";
import Hint from "@/components/ui/Hint";
import PageHeader from "@/components/ui/PageHeader";
import NewTab from "@/components/ui/NewTab";
import { CHARACTERS } from "@/lib/characters";
import { MELEE_LESSON_TOPICS } from "@/lib/meleeLessonTopics";
import { pageMeta } from "@/lib/siteMeta";
import { T } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";

export const metadata: Metadata = pageMeta(
  "Getting better at Melee",
  "For Melee players who know the basics: community lessons by topic, trainers, your own replay stats, character pages and a place to ask.",
);

const FUNDAMENTALS = "https://docs.google.com/document/d/1eam_3cZFxgSZ_vCvI9Zp5QoXYIjs5c3avjcTwPU6Ap4/edit";
const TRAINING_MODE = "https://github.com/AlexanderHarrison/TrainingMode-CommunityEdition/releases/latest";

// Every Arcade trainer that practises a Melee skill, in the order of the topics they belong to.
const TRAINERS: { href: string; title: MessageKey }[] = [...new Map(MELEE_LESSON_TOPICS.flatMap((t) => t.trainers).map((tr) => [tr.href, tr])).values()];

// Text goes through <T> (the browser's phrases), so the page stays prerendered: reading the language on the server
// would make every visit wait for it.
function Section({ id, title, body, children }: { id: string; title: MessageKey; body: MessageKey; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="learn-part">
      <h2 id={id} className="flex items-center gap-2 font-bold"><T k={title} /><Hint><T k={body} /></Hint></h2>
      {children}
    </section>
  );
}

export default function ImprovePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      {/* The sentences under the title and headings are behind "?" (round 1625), like the New players page. */}
      <PageHeader title={<T k="media.improve.title" />} hint={<T k="media.improve.intro" />} />

      {/* The practice tool (docs/practice-tool-plan.md) replaced round 1262's three-focus plan. */}
      <Link href="/practice" className="card card-cut flex flex-wrap items-center justify-between gap-3 p-5">
        <span className="min-w-0 grow basis-60">
          <span className="block font-display text-xl font-bold uppercase italic"><T k="practice.title" /></span>
          <span className="block text-sm text-muted"><T k="practice.link.improve" /></span>
        </span>
        <span className="btn btn-lg btn-primary shrink-0"><T k="practice.link.open" /></span>
      </Link>

      <Section id="study" title="media.improve.study" body="media.improve.studyBody">
        <ul className="grid gap-2 sm:grid-cols-2">
          {MELEE_LESSON_TOPICS.map((topic) => (
            <li key={topic.key}>
              <Link href={`/games/melee?topic=${topic.key}#topic-${topic.key}`} className="flex items-center justify-between gap-2 learn-row">
                <span className="font-semibold"><T k={topic.title} /></span>
                <span className="shrink-0 text-muted"><T k="media.topic.count" values={{ n: topic.videos.length }} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="practise" title="media.improve.practise" body="media.improve.practiseBody">
        <div className="flex flex-wrap gap-2">
          {TRAINERS.map((tr) => (
            <Link key={tr.href} href={tr.href} className="btn btn-sm btn-outline"><T k={tr.title} /></Link>
          ))}
        </div>
        <a href={TRAINING_MODE} target="_blank" rel="noopener noreferrer" className="link self-start py-0.5 text-sm">
          <T k={"media.improve.trainingMode"} />&nbsp;<Icon name="external" /><NewTab />
        </a>
      </Section>

      <Section id="numbers" title="media.improve.numbers" body="media.improve.numbersBody">
        <Link href="/replays" className="btn btn-sm btn-outline self-start"><T k={"media.improve.numbersLink"} /></Link>
      </Section>

      <Section id="character" title="media.improve.character" body="media.improve.characterBody">
        <FighterGrid game="melee" base="/games/melee" fighters={CHARACTERS.melee} />
      </Section>

      <Section id="read" title="media.improve.read" body="media.improve.readBody">
        <a href={FUNDAMENTALS} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline self-start">
          <T k={"media.improve.readLink"} /> <Icon name="external" /><NewTab />
        </a>
      </Section>

      <Section id="ask" title="media.improve.ask" body="media.improve.askBody">
        <div className="flex flex-wrap gap-2">
          <Link href="/discuss/new?game=melee" className="btn btn-sm btn-outline"><T k={"media.improve.askLink"} /></Link>
          <Link href="/play" className="btn btn-sm btn-outline"><T k={"media.improve.playLink"} /></Link>
        </div>
      </Section>
    </section>
  );
}
