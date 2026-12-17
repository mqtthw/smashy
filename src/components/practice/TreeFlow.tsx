"use client";
// The Tree's flow view (lib/practiceTreeFlow.ts): the open branch's branches as cards, each branch in a card as a
// "When" box with its answer in a "Do" box beside it, and "-> 2.1" in a note as a "Next" button to that branch.
// Round 1588 (Matthew: "Look at that visual from a beginner's pov - improve the visual and make it easy to
// follow"): the boxes say what they are, a row shows its first answer and keeps the others one click away, what to
// know about a situation sits with the situation, and notes that aren't answers are plain boxes, not red and green.
import { useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { CHALK, stickerIcon } from "@/lib/practiceBoard";
import { pathTo, type Tree } from "@/lib/practiceTree";
import { flowParts, flowSteps, leadNumber, plainTitle, type FlowJump, type FlowLine, type FlowStep } from "@/lib/practiceTreeFlow";

const MARK_COLOR = ["transparent", CHALK[1], CHALK[3], CHALK[4]] as const;
const ALL_KEY = "smashy.practice.tree.flowAll";
const COLS = "sm:grid-cols-[minmax(0,5fr)_1.5rem_minmax(0,8fr)]";
const LABEL = "text-[11px] font-bold uppercase tracking-wider";

function Head({ step }: { step: FlowStep }) {
  const src = step.icon ? stickerIcon(step.icon) : null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" width={20} height={20} loading="lazy" className="shrink-0" style={{ width: 20, height: 20 }} />}
      {step.mark > 0 && <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/30" style={{ background: MARK_COLOR[step.mark] }} aria-hidden="true" />}
    </>
  );
}

/** Where an answer leads: one button per branch, named without its number. */
function Next({ jumps, onGo }: { jumps: FlowJump[]; onGo: (id: string) => void }) {
  const t = useT();
  if (!jumps.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <span className={`${LABEL} text-muted`}>{t("practice.tree.flow.next")}</span>
      {jumps.map((j) => (
        <button key={j.id} type="button" className="rounded-full border border-line-strong bg-background px-2.5 py-0.5 text-left text-meta font-semibold normal-case hover:border-brand hover:text-brand" aria-label={t("practice.tree.flow.go", { name: j.title })} onClick={() => onGo(j.id)}>
          {plainTitle(j.title)} <span aria-hidden="true">→</span>
        </button>
      ))}
    </div>
  );
}

/** The answers in a "Do" box: the first one, and the others when asked for (numbered, first choice first). */
function Answers({ answers, jumps, all, onGo }: { answers: FlowLine[][]; jumps: FlowJump[]; all: boolean; onGo: (id: string) => void }) {
  const t = useT();
  const [more, setMore] = useState(false);
  const every = all || more;
  const shown = every ? answers : answers.slice(0, 1);
  const numbered = every && answers.length > 1;
  return (
    <>
      {shown.map((a, i) => (
        <div key={i} className={numbered ? "flex gap-2" : ""}>
          {numbered && <span className="w-3 shrink-0 font-bold text-success" aria-hidden="true">{i + 1}</span>}
          <div className="min-w-0">
            <p className="break-words font-semibold">{a[0].text}</p>
            {a.slice(1).map((l, k) => <p key={k} className="break-words text-sm text-muted">{l.text}</p>)}
          </div>
        </div>
      ))}
      {!all && answers.length > 1 && (
        <button type="button" className="self-start text-meta font-semibold normal-case text-muted underline-offset-2 hover:text-brand hover:underline" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? t("practice.tree.flow.fewer") : t("practice.tree.flow.others", { n: answers.length - 1 })}
        </button>
      )}
      <Next jumps={jumps} onGo={onGo} />
    </>
  );
}

function Details({ lines }: { lines: FlowLine[] }) {
  return <>{lines.map((l, i) => <p key={i} className="break-words text-sm font-normal text-muted">{l.text}</p>)}</>;
}

/** One branch: a "When" box and its "Do" box, or one plain box when its notes hold no answer. What's under it opens in place. */
function Row({ step, onGo, open, all }: { step: FlowStep; onGo: (id: string) => void; open: boolean; all: boolean }) {
  const t = useT();
  const [shown, setShown] = useState(open);
  const { know, answers } = flowParts(step.lines);
  const acts = answers.length > 0 || step.jumps.length > 0;
  const more = step.steps.length;
  const toggle: ReactNode = more > 0 && (
    <button type="button" className="mt-0.5 self-start rounded-full border border-line-strong px-2 py-0.5 text-meta font-semibold normal-case hover:border-brand hover:text-brand" aria-expanded={shown} onClick={() => setShown(!shown)}>
      {shown ? "▾" : "▸"} {t("practice.tree.flow.more", { n: more })}
    </button>
  );
  const name = (
    <p className="flex items-center gap-1.5 break-words font-semibold">
      <Head step={step} />
      <span className="min-w-0">{step.title}</span>
    </p>
  );
  return (
    <li className="flex flex-col gap-2">
      {acts ? (
        <div className={`grid grid-cols-1 gap-1.5 ${COLS} sm:items-stretch`}>
          <div className="flex flex-col justify-center gap-0.5 rounded-lg border-l-4 border-danger bg-danger/10 px-3 py-2">
            <span className={`${LABEL} text-danger sm:hidden`}>{t("practice.tree.flow.when")}</span>
            {name}
            <Details lines={know} />
            {toggle}
          </div>
          <span className="hidden items-center justify-center text-xl text-muted sm:flex" aria-hidden="true">→</span>
          <div className="ml-5 flex flex-col justify-center gap-1 rounded-lg border-l-4 border-success bg-success/10 px-3 py-2 sm:ml-0">
            <span className={`${LABEL} text-success sm:hidden`}>{t("practice.tree.flow.do")}</span>
            <Answers answers={answers} jumps={step.jumps} all={all} onGo={onGo} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-0.5 rounded-lg border border-line bg-surface/40 px-3 py-2">
          {name}
          <Details lines={know} />
          {toggle}
        </div>
      )}
      {more > 0 && shown && (
        <ul className="ml-3 flex flex-col gap-2 border-l-2 border-line-strong pl-3">
          {step.steps.map((s) => <Row key={s.id} step={s} onGo={onGo} open={false} all={all} />)}
        </ul>
      )}
    </li>
  );
}

const readAll = (): boolean => {
  try {
    return localStorage.getItem(ALL_KEY) === "1";
  } catch {
    return false;
  }
};

export default function TreeFlow({ tree, id, onGo }: { tree: Tree; id: string; onGo: (id: string) => void }) {
  const t = useT();
  const [all, setAllState] = useState(readAll);
  const setAll = (v: boolean) => {
    setAllState(v);
    try {
      localStorage.setItem(ALL_KEY, v ? "1" : "0");
    } catch {}
  };
  const cards = flowSteps(tree, id);
  // A top branch is the overview, so what's inside its boxes starts closed; further down it starts open.
  const open = pathTo(tree, id).length > 1;
  const several = (s: FlowStep): boolean => flowParts(s.lines).answers.length > 1 || s.steps.some(several);
  // A branch with its own branches is a card; one with nothing under it is a row.
  return (
    <div className="flex flex-col gap-4 normal-case">
      {cards.some(several) && (
        <button type="button" className="self-end rounded-full border border-line px-2.5 py-0.5 text-meta hover:bg-surface" aria-pressed={all} onClick={() => setAll(!all)}>
          {all ? t("practice.tree.flow.first") : t("practice.tree.flow.all")}
        </button>
      )}
      <ul className="flex flex-col gap-4">
        {cards.map((c) => {
          if (!c.steps.length) return <Row key={c.id} step={c} onGo={onGo} open={open} all={all} />;
          const { know, answers } = flowParts(c.lines);
          const number = leadNumber(c.title);
          const twoBoxes = c.steps.some((s) => flowParts(s.lines).answers.length > 0 || s.jumps.length > 0);
          return (
            <li key={c.id} className="flex flex-col gap-2.5 rounded-xl border border-line-strong p-3 sm:p-4">
              <button type="button" className="flex items-center gap-2 self-start text-left text-lg font-bold leading-snug hover:text-brand" onClick={() => onGo(c.id)}>
                <Head step={c} />
                {number && <span className="shrink-0 rounded-md bg-brand/20 px-1.5 py-0.5 text-sm tabular-nums text-brand">{number}</span>}
                <span className="min-w-0 break-words">{number ? plainTitle(c.title) : c.title}</span>
              </button>
              {know.length > 0 && (
                <div className="flex flex-col gap-1 rounded-lg border-l-4 border-warning bg-warning/10 px-3 py-2">
                  <span className={`${LABEL} text-warning`}>{t("practice.tree.flow.know")}</span>
                  {know.map((l, i) => <p key={i} className="break-words text-sm">{l.text}</p>)}
                </div>
              )}
              {(answers.length > 0 || c.jumps.length > 0) && (
                <div className="flex flex-col gap-1 rounded-lg border-l-4 border-success bg-success/10 px-3 py-2">
                  <span className={`${LABEL} text-success`}>{t("practice.tree.flow.do")}</span>
                  <Answers answers={answers} jumps={c.jumps} all onGo={onGo} />
                </div>
              )}
              {twoBoxes && (
                <div className={`hidden gap-1.5 px-3 sm:grid ${COLS}`} aria-hidden="true">
                  <span className={`${LABEL} text-danger`}>{t("practice.tree.flow.when")}</span>
                  <span />
                  <span className={`${LABEL} text-success`}>{t("practice.tree.flow.do")}</span>
                </div>
              )}
              <ul className="flex flex-col gap-2">
                {c.steps.map((s) => <Row key={s.id} step={s} onGo={onGo} open={open} all={all} />)}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
