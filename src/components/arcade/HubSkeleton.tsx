// The Arcade page while today's puzzles are read (round 1625): the same hero, shelves and card sizes as ArcadeHub, from
// the same styles. The old placeholder was a few short cards, so "More Smash games" showed and then jumped far down.
import { Bone } from "@/components/ui/Skeleton";
import type { MessageKey } from "@/lib/i18n/base";
import { T } from "@/lib/i18n/client";
import "./arcadeHub.css";

const SHELVES: { title: MessageKey; cards: number; big?: boolean }[] = [
  { title: "history.arcade.sec.daily", cards: 3, big: true },
  { title: "history.arcade.sec.trivia", cards: 4 },
  { title: "history.arcade.sec.frames", cards: 4 },
  { title: "history.arcade.sec.trainers", cards: 5 },
  { title: "history.arcade.sec.ult", cards: 5 },
];

const BOARD: MessageKey[] = ["history.arcade.hero.today", "history.arcade.hero.streak", "history.arcade.hero.next"];

export default function HubSkeleton() {
  return (
    <div className="flex flex-col gap-7">
      <p role="status" className="sr-only"><T k="ui.loading" /></p>
      <div aria-hidden="true" className="ah-hero">
        <div className="ah-marquee">
          <span className="ah-strips"><span /><span /><span /></span>
          <div className="ah-hero-main">
            <p className="ah-eyebrow"><T k="history.arcade.card.tag" /></p>
            <p className="ah-logo"><T k="history.arcade.title" /></p>
            <Bone className="order-2 h-12 w-56" />
          </div>
        </div>
        <dl className="ah-board">
          {BOARD.map((k) => (
            <div key={k}>
              <dt><T k={k} /></dt>
              <dd>{"\u00a0"}<Bone className="h-[0.8em] w-[2.5em]" /></dd>
            </div>
          ))}
        </dl>
      </div>
      <div aria-hidden="true" className="ah-jump">
        {[0, 1, 2, 3, 4].map((i) => <Bone key={i} className="h-10 w-20 shrink-0 -skew-x-12" />)}
      </div>
      {SHELVES.map((s) => (
        <div key={s.title} aria-hidden="true" className="ah-shelf">
          <div className="ah-shelf-head"><h2 className="ah-head"><T k={s.title} /></h2></div>
          <div className={`ah-row ${s.big ? "ah-row-big" : ""}`}>
            {Array.from({ length: s.cards }, (_, i) => (
              <Bone key={i} className={s.big ? "ah-bone-big" : "ah-bone"} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
