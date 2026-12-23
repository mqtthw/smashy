"use client";
// Guides from top players (round 1276, lib/practiceGuides.ts): each guide's flowchart in short, every step linking to
// its moment in the video, and a button that adds the guide's practice routine.
import Icon from "@/components/ui/Icon";
import { useState } from "react";
import NewTab from "@/components/ui/NewTab";
import { useLang, useT } from "@/lib/i18n/client";
import { meleeName, newId, LIMITS } from "@/lib/practice";
import { at, clockAt, GUIDES, guideRoutine, type Guide, type GuideStep } from "@/lib/practiceGuides";
import { usePractice } from "@/lib/practiceStore";

function Steps({ g, steps, depth = 0 }: { g: Guide; steps: GuideStep[]; depth?: number }) {
  const lang = useLang();
  const t = useT();
  return (
    <ol className={`flex flex-col gap-2 ${depth ? "ml-3 border-l-2 border-line pl-3" : ""}`}>
      {steps.map((s, i) => (
        <li key={i} className="flex flex-col gap-1 text-sm">
          <p>
            <span className="font-semibold">{t("practice.guides.if", { when: s.when[lang] })}</span>{" "}
            <a href={at(g.url, s.at)} target="_blank" rel="noopener noreferrer" className="link whitespace-nowrap text-meta">
              <Icon name="triangleRight" /> {clockAt(s.at)}
              <NewTab />
            </a>
          </p>
          <p className="text-muted"><Icon name="arrowRight" /> {s.then[lang]}</p>
          {s.next && <Steps g={g} steps={s.next} depth={depth + 1} />}
        </li>
      ))}
    </ol>
  );
}

export default function Guides({ save }: { save: (r: ReturnType<typeof guideRoutine>) => boolean }) {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const [full, setFull] = useState(false);
  const [who, setWho] = useState("");
  const chars = [...new Set(GUIDES.flatMap((g) => [g.as, g.vs ?? ""]).filter(Boolean))].sort((a, b) => (meleeName(a) ?? a).localeCompare(meleeName(b) ?? b));
  const shown = who ? GUIDES.filter((g) => g.as === who || g.vs === who) : GUIDES;
  const have = new Set(p.doc.routines.map((r) => r.name));
  const dateFmt = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <section aria-labelledby="guides" className="card flex flex-col gap-3 p-4">
      <div>
        <h2 id="guides" className="font-bold">{t("practice.guides.title")}</h2>
        <p className="text-sm text-muted">{t("practice.guides.body")}</p>
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm">
        {t("practice.guides.filter")}
        <select className="field py-1" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">{t("practice.guides.filterAll")}</option>
          {chars.map((k) => (
            <option key={k} value={k}>
              {meleeName(k) ?? k}
            </option>
          ))}
        </select>
      </label>
      <ul className="flex flex-col gap-2">
        {shown.map((g) => {
          const name = g.routine.name[lang];
          return (
            <li key={g.key}>
              <details className="card p-3">
                <summary className="cursor-pointer">
                  <span className="font-semibold">{g.title[lang]}</span>
                  <span className="block text-meta text-muted">
                    {g.vs
                      ? t("practice.guides.meta", { by: g.by, as: meleeName(g.as) ?? g.as, vs: meleeName(g.vs) ?? g.vs, date: dateFmt.format(new Date(g.posted)) })
                      : t("practice.guides.metaAll", { by: g.by, as: meleeName(g.as) ?? g.as, date: dateFmt.format(new Date(g.posted)) })}
                  </span>
                </summary>
                <div className="mt-3 flex flex-col gap-3">
                  <p className="text-sm">{g.about[lang]}</p>
                  <Steps g={g} steps={g.steps} />
                  <p className="text-meta text-muted">{t("practice.guides.credit", { by: g.by })}</p>
                  {g.doc && (
                    <p className="text-meta">
                      <a href={g.doc.url} target="_blank" rel="noopener noreferrer" className="link">
                        {t("practice.guides.doc", { by: g.doc.by })}
                        <NewTab />
                      </a>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={have.has(name)}
                      onClick={() => setFull(!save(guideRoutine(g, lang, newId)))}
                    >
                      {have.has(name) ? <><Icon name="check" /> {t("practice.goals.have")}</> : <><Icon name="plus" /> {t("practice.guides.add")}</>}
                    </button>
                    <a href={g.url} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">
                      {t("practice.guides.watch")}
                      <NewTab />
                    </a>
                  </div>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      {full && <p className="text-meta text-danger" role="alert">{t("practice.routines.full", { n: LIMITS.routines })}</p>}
      <p className="text-meta text-muted">{t("practice.guides.more")}</p>
    </section>
  );
}
