import type { Metadata } from "next";
import GameBadge from "@/components/GameBadge";
import Logo from "@/components/Logo";
import { YourSetCard } from "@/components/host/MySetButton";
import Scoreboard, { BoardPill } from "@/components/host/Scoreboard";
import Icon, { ICON_NAMES } from "@/components/ui/Icon";
import Avatar from "@/components/ui/Avatar";
import EmptyState from "@/components/ui/EmptyState";
import Hint from "@/components/ui/Hint";
import Spoiler, { InlineSpoiler } from "@/components/ui/Spoiler";
import ThreadRow from "@/components/discuss/ThreadRow";
import type { Post } from "@/lib/posts";
import { SetCard } from "@/components/brackets/BracketView";
import TabBar from "@/components/ui/TabBar";
import type { BracketSet, SetPlayer } from "@/lib/brackets/types";
import { CardListSkeleton, FeedSkeleton, ScoreboardSkeleton, SetSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Design system", robots: { index: false, follow: false } };

// The living reference for Smashy's look. Everything here uses the real tokens and classes
// from globals.css, so if this page looks right, the app does too.

const COLORS: { group: string; tokens: [name: string, use: string][] }[] = [
  {
    group: "Planes, from the page up",
    tokens: [
      ["inset", "A hole: fields, date tiles"],
      ["plane-0", "Page"],
      ["card-bg", "Cards"],
      ["plane-2", "On a card, a row pointed at"],
      ["plane-3", "On a floating panel"],
      ["board", "Behind a set"],
    ],
  },
  {
    group: "What to do",
    tokens: [
      ["select", "You are here, this is picked"],
      ["action", "The button to press"],
      ["btn-light", "Follow, Sign in"],
      ["btn-quiet", "Other buttons"],
    ],
  },
  {
    group: "Text and lines",
    tokens: [
      ["foreground", "Text"],
      ["muted", "Timestamps, counts"],
      ["brand", "Links"],
      ["line", "Dividers"],
      ["field-edge", "Edge of a field"],
    ],
  },
  {
    group: "Meaning",
    tokens: [
      ["like", "Liked heart"],
      ["repost", "Reposted"],
      ["success", "Saved, approved"],
      ["warning", "Needs attention"],
      ["danger", "Errors, delete"],
      ["player-2", "Second player, when two take turns"],
    ],
  },
  {
    group: "Games",
    tokens: [
      ["melee", "Melee"],
      ["ultimate", "Ultimate"],
      ["pplus", "Project+"],
    ],
  },
];

const player = (name: string, seed: number, score: number | null, won = false): SetPlayer => ({ name, prefix: null, seed, score, won }) as SetPlayer;
const set = (id: string, state: BracketSet["state"], a: SetPlayer | null, b: SetPlayer | null): BracketSet =>
  ({ id: `design-${id}`, identifier: id, state, roundLabel: "Winners Semi-Final", players: [a, b], waitingOn: [null, "Winner of H"], setup: null, reported: false }) as unknown as BracketSet;
const SETS = [
  set("F", "done", player("Bjorn", 1, 3, true), player("Flo", 4, 1)),
  set("G", "live", player("xXDarkSephirothMaster9000Xx", 2, 1), player("Kagebi", 3, 2)),
  set("K", "pending", player("Bjorn", 1, null), null),
];

const thread = (id: string, t: Partial<Post>): Post =>
  ({ id, body: "", spoiler: false, vsCharacter: null, game: "general", character: null, flair: "question", createdAt: "2026-11-20T18:00:00Z", replyCount: 0, likeCount: 0, author: { tag: "Bjorn", avatarUrl: null }, ...t }) as Post;
const THREADS = [
  thread("1", { title: "What's the best set you've watched this year?", body: "Link it if you can. Mine kicked off a whole rivalry.", game: "melee", replyCount: 12, likeCount: 31 }),
  thread("2", { title: "Fox into Marth on Final Destination", body: "How do you get in without eating a grab every time?", flair: "analysis", game: "melee", character: "fox", vsCharacter: "marth", replyCount: 4, likeCount: 7, author: { tag: "Kagebi" } as Post["author"] }),
  thread("3", { title: "Grand finals reset, talk about it here", flair: "discussion", game: "ultimate", spoiler: true, replyCount: 88, likeCount: 140, author: { tag: "Flo" } as Post["author"] }),
];

const TYPE: [cls: string, label: string, sample: string][] = [
  ["font-display text-[2.375rem] leading-none font-bold italic uppercase", "Page title · h1 text-2xl · 28 to 38, Tomorrow", "Smash history"],
  ["font-display text-[1.0625rem] font-semibold italic uppercase tracking-[0.015em]", "Section title · h2 · 17/22, Tomorrow", "Big online brackets"],
  ["text-base font-bold", "Card title · h3, or h2 inside a card · 16/22", "Find people to play right now"],
  ["title-plain text-2xl", "What people wrote · title-plain · upright, as typed", "Saturday Night Smash #42"],
  ["text-body", "Body · 15/23", "Bring your own controller. Doors open at noon, brackets start at one."],
  ["text-meta text-muted", "Meta · 13/18", "Dec 20–21 · Orlando · 170 entrants"],
  ["text-meta uppercase tracking-wide text-muted", "Micro label · 12/16 · our own labels only", "Winners round 2"],
  ["text-display tabular-nums", "Big number · text-display tabular-nums · 31/36, Tomorrow", "3 – 2"],
  ["font-mono text-meta", "Mono · codes people copy", "Netplay code 1A2B-3C4D"],
];

const SPACING: [px: number, cls: string, use: string][] = [
  [4, "1", "Icon to count"],
  [8, "2", "Between chips"],
  [12, "3", "Avatar to text, post rows"],
  [16, "4", "Page gutter, card padding"],
  [24, "6", "Between sections"],
  [32, "8", "Page top on forms"],
];

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-b border-line px-4 py-6">
      <div>
        <h2 className="text-title font-bold">{title}</h2>
        {note && <p className="mt-1 text-meta text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export default function DesignPage() {
  return (
    <div>
      <header className="flex flex-col gap-4 border-b border-line px-4 py-6">
        <h1>
          <Logo className="text-5xl" label="Smashy design system" />
        </h1>
        <p className="max-w-prose text-muted">
          Solid plates on a dark room. Depth is a step in color, not an outline. Gold means picked, red means press. One slant, 12 degrees.
        </p>
        <a href="/design/identity" className="link text-sm">Mockups: the &ldquo;Full identity&rdquo; direction (not live) <Icon name="arrowRight" /></a>
      </header>

      <Section title="Color" note="Use the token name in a class: bg-surface, text-muted, border-line, text-danger.">
        {COLORS.map((g) => (
          <div key={g.group} className="flex flex-col gap-2">
            <h3 className="text-meta font-semibold uppercase tracking-wide text-muted">{g.group}</h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {g.tokens.map(([name, use]) => (
                <li key={name} className="card flex items-center gap-3 p-2">
                  <span className="h-9 w-9 shrink-0 rounded-[3px] border border-line" style={{ background: `var(--${name})` }} />
                  <span className="min-w-0">
                    <code className="block truncate font-mono text-meta font-semibold">{name}</code>
                    <span className="block truncate text-meta text-muted">{use}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Section>

      <Section title="Type" note="Instrument Sans for text and numbers, Tomorrow for titles, Geist Mono for codes.">
        <ul className="flex flex-col gap-4">
          {TYPE.map(([cls, label, sample]) => (
            <li key={label} className="flex flex-col gap-1">
              <span className="text-meta text-muted">{label}</span>
              <span className={cls}>{sample}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Spacing and shape" note="Tailwind's 4px steps. Corners are nearly square: 4px on cards, 3px on buttons and fields, 2px on labels.">
        <ul className="flex flex-col gap-2">
          {SPACING.map(([px, cls, use]) => (
            <li key={px} className="flex items-center gap-3 text-meta">
              <code className="w-14 shrink-0 font-mono">{cls} · {px}</code>
              <span className="h-3 shrink-0 bg-muted" style={{ width: px * 2 }} />
              <span className="text-muted">{use}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Cards and lists" note='className="card". Add card-cut for the important one on a page. A list is one card with "divide-y divide-line" and a row per item, never a stack of cards.'>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card p-4">card</div>
          <div className="card card-cut p-4">card card-cut</div>
          <a href="#cards" id="cards" className="card p-4">a.card (point at it)</a>
          <div className="pop-panel p-4">pop-panel (floats)</div>
        </div>
        <ul className="card divide-y divide-line">
          {[["NOV", "18", "Saturday Night Smash #42", "San Antonio"], ["NOV", "20", "Texas Smash Weekly", "Austin"], ["DEC", "4", "Hump Day Melee #14", "Austin"]].map(([m, d, name, city], i) => (
            <li key={name}>
              <a href="#cards" className="flex items-center gap-3 px-3 py-2.5">
                <span className={`date-bubble ${i === 0 ? "date-bubble-live" : ""}`}>
                  <span className={`text-[0.625rem] font-bold ${i === 0 ? "" : "text-brand"}`}>{m}</span>
                  <span className="text-lg font-bold">{d}</span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{name}</span>
                  <span className="block text-meta text-muted">{city}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <div className="banner-up p-4 pl-5 font-bold">banner-up: your set is called</div>
        <EmptyState title="Nothing here yet" body="<EmptyState> from components/ui." action={<button type="button" className="btn btn-md btn-primary">Start one</button>} />
      </Section>

      <Section title="Buttons" note='Always three classes: btn, a size, a tone. Example: className="btn btn-md btn-primary".'>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-md btn-primary">Post</button>
          <button type="button" className="btn btn-md btn-inverse">Follow</button>
          <button type="button" className="btn btn-md btn-outline">Edit profile</button>
          <button type="button" className="btn btn-md btn-ghost">Cancel</button>
          <button type="button" className="btn btn-md btn-danger">Delete</button>
          <button type="button" className="btn btn-md btn-primary" disabled aria-busy="true">Posting…</button>
          <button type="button" className="btn btn-md btn-primary" disabled>Post</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-sm btn-primary">Small</button>
          <button type="button" className="btn btn-md btn-primary">Medium</button>
          <button type="button" className="btn btn-lg btn-primary">Large</button>
          <button type="button" className="btn btn-lg btn-primary btn-hero">Sign up</button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-meta">
          <dt className="font-semibold">primary</dt><dd className="text-muted">The main action: red, capitals, a cut corner.</dd>
          <dt className="font-semibold">hero</dt><dd className="text-muted">Add to primary for the one big action on a page (Sign up, See the results).</dd>
          <dt className="font-semibold">inverse</dt><dd className="text-muted">Follow, Sign in, the main action on a board: a light plate.</dd>
          <dt className="font-semibold">outline</dt><dd className="text-muted">Secondary actions next to a primary one: a quiet plate.</dd>
          <dt className="font-semibold">ghost</dt><dd className="text-muted">Toolbar actions and Cancel.</dd>
          <dt className="font-semibold">danger</dt><dd className="text-muted">Delete, Remove.</dd>
        </dl>
      </Section>

      <Section title="Form fields" note='className="field" on inputs, text areas and dropdowns. Errors use text-danger under the form.'>
        <div className="flex max-w-sm flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-meta font-semibold">Tag</span>
            <input id="design-tag" className="field" placeholder="Your player tag" defaultValue="Bjorn" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-meta font-semibold">Main game</span>
            <select id="design-game" className="field" defaultValue="melee">
              <option value="melee">Melee</option>
              <option value="ultimate">Ultimate</option>
              <option value="pplus">Project+</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-meta font-semibold">Bio</span>
            <textarea id="design-bio" className="field" rows={2} placeholder="Mains, region, what you're working on" />
          </label>
          <label className="flex items-center gap-2"><input id="design-check" type="checkbox" defaultChecked /> Looking for doubles</label>
          <label className="flex items-center gap-2"><input id="design-check2" type="checkbox" /> Share to the Feed</label>
          <div className="flex gap-4">
            <label className="flex items-center gap-2"><input id="design-r1" type="radio" name="design-r" defaultChecked /> Online</label>
            <label className="flex items-center gap-2"><input id="design-r2" type="radio" name="design-r" /> In person</label>
          </div>
          <div className="flex items-center gap-4">
            <input id="design-s1" type="checkbox" role="switch" aria-label="Example switch, on" defaultChecked />
            <input id="design-s2" type="checkbox" role="switch" aria-label="Example switch, off" />
            <input id="design-range" type="range" aria-label="Example slider" className="flex-1" />
          </div>
          <p className="text-meta text-danger">That tag is taken. Try adding your city.</p>
        </div>
      </Section>

      <Section title="Chips and badges" note='Chips pick options (className="chip" around a hidden radio). Badges label things (className="badge" plus a color).'>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Example chips</legend>
          {["Neutral", "Edgeguarding", "Ledge tech", "Punish game"].map((c, i) => (
            <label key={c} className="chip">
              <input id={`design-chip-${i}`} type="checkbox" className="sr-only" defaultChecked={i === 0} />
              {c}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <GameBadge game="melee" entrants={48} />
          <GameBadge game="ultimate" />
          <GameBadge game="pplus" />
          <span className="badge bg-brand/10 text-brand">3 open</span>
          <span className="badge bg-success/10 text-success">Approved</span>
          <span className="badge bg-warning/15 text-warning">Pending</span>
          <span className="badge border border-line font-normal">Teen account</span>
          <span className="badge bg-surface-2 text-muted">Coming soon</span>
        </div>
      </Section>

      <Section
        title="Scoreboard"
        note='A set, wherever it shows: <Scoreboard> from components/host on className="board". A plate one step above a card, with the score in a dark slot. Notices around a set ("your next set is waiting on…") stay on ordinary cards.'
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Scoreboard label="Winners Semi-Final · Best of 3" status="live" statusText="Game 2" left={{ name: "Bjorn", score: 1 }} right={{ name: "Flo", score: 0 }} />
          <Scoreboard label="Set F · Best of 3" status="final" left={{ name: "Bjorn", score: 2 }} right={{ name: "xXDarkSephirothMaster9000Xx_TX", score: 1 }} winner={1} />
          <Scoreboard label="Set K · Best of 5" status="waiting" left={{ name: "Bjorn" }} right={{ name: <span className="font-semibold text-muted">Winner of H</span> }} />
          <YourSetCard opponent="Flo" setup="Setup 3" reported={false} />
          <YourSetCard opponent="Flo" setup={null} reported />
        </div>
        <div className="board flex flex-wrap items-center gap-2 p-3">
          <BoardPill status="live" />
          <BoardPill status="ready" />
          <BoardPill status="reported" />
          <BoardPill status="waiting" />
          <BoardPill status="final" />
        </div>
      </Section>

      <Section title="Bracket sets" note="<SetCard> from components/brackets. The winner's score is a light plate; a red bar down the left means it's being played; a gold frame means your search found it.">
        <div className="grid gap-3 sm:grid-cols-2">
          {SETS.map((s) => <SetCard key={s.id} s={s} source="startgg" query="" />)}
          <SetCard s={SETS[0]} source="startgg" query="" found />
        </div>
      </Section>

      <Section title="Help and spoilers" note="<Hint> holds a line that would crowd the page. <Term> underlines a Smash word. <Spoiler> covers a post until tapped.">
        <div className="flex items-center gap-2">
          <span className="font-semibold">Seeding</span> <Hint>Seeds decide who plays whom first.</Hint>
        </div>
        <p>The winner was <InlineSpoiler>somebody</InlineSpoiler>, in five games.</p>
        <Spoiler><p className="py-6">A covered post.</p></Spoiler>
      </Section>

      <Section title="Icons" note="<Icon name=…> from components/ui: line icons in the color and size of the text around them. Use these instead of emoji, which look different on every phone.">
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {ICON_NAMES.map((name) => (
            <li key={name} className="card flex items-center gap-2 p-2">
              <Icon name={name} className="text-xl" />
              <code className="truncate font-mono text-meta">{name}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Tabs" note="<TabBar> from components/ui. Slanted plates; the active one is gold.">
        <div className="card overflow-hidden">
          <TabBar
            label="Example tabs"
            active="melee"
            tabs={[
              { key: "all", label: "All", href: "/design" },
              { key: "melee", label: "Melee", href: "/design" },
              { key: "ultimate", label: "Ultimate", href: "/design" },
              { key: "pplus", label: "P+", href: "/design" },
            ]}
          />
        </div>
      </Section>

      <Section title="Post" note="Avatar, name row, body, action row. 16px gutter, 12px between avatar and text, divider between posts.">
        <article className="card flex gap-3 p-4">
          <Avatar name="Bjorn" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-1 text-body">
              <span className="font-bold">Bjorn</span>
              <span className="text-muted">@bjornfox · 2h</span>
              <GameBadge game="melee" />
            </div>
            <p>
              Finally beat my Marth demon at SA Melee Monday. Shield drop to up-B was the whole set.{" "}
              <span className="link">#SSBM_FOX</span>
            </p>
            <div className="post-actions">
              <span className="flex items-center gap-1.5"><Icon name="chat" /> 4</span>
              <span className="flex items-center gap-1.5 text-repost"><Icon name="repeat" /> 2</span>
              <span className="flex items-center gap-1.5 text-like"><Icon name="heart" /> 18</span>
            </div>
          </div>
        </article>
        <div className="flex items-center gap-3">
          <Avatar name="Bjorn" size="sm" />
          <Avatar name="Bjorn" size="md" />
          <Avatar name="Bjorn" size="lg" />
          <span className="text-meta text-muted">Avatar sizes: sm, md, lg</span>
        </div>
      </Section>

      <Section title="Threads" note="<ThreadRow> from components/discuss, inside one card with quiet lines between.">
        <ul className="card divide-y divide-line">
          {THREADS.map((p) => <ThreadRow key={p.id} post={p} now={Date.parse("2026-11-21T18:00:00Z") / 1000} />)}
        </ul>
      </Section>

      <Section title="Loading placeholders" note="components/ui/Skeleton: Feed, CardList, People, Profile, Bracket, Set, Scoreboard, Clip, Page. Use as a Suspense fallback in the shape of what's coming.">
        <div className="overflow-hidden card">
          <FeedSkeleton count={2} label="Example: loading posts" />
        </div>
        <CardListSkeleton count={1} label="Example: loading cards" />
        <div className="overflow-hidden card">
          <SetSkeleton />
          <ScoreboardSkeleton />
        </div>
      </Section>

      <Section title="Brand">
        <div className="flex flex-wrap items-end gap-6">
          <Logo className="text-6xl" />
          <Logo markOnly className="text-6xl" />
        </div>
        <p className="text-meta text-muted">
          Wordmark in heavy serif capitals with a flame fill, a white band and a dark outline, and a diagonal cross through the S. It is drawn artwork (no font), so it looks the same on light and dark.
        </p>
      </Section>
    </div>
  );
}
