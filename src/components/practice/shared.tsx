"use client";
// Small pieces the practice screens share (docs/practice-tool-plan.md).
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import NewTab from "@/components/ui/NewTab";
import { useT } from "@/lib/i18n/client";
import { isOwnPage, type Goal, type Routine } from "@/lib/practice";

/** "4:05", or "1:02:09" past an hour. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export const routineMinutes = (r: Routine): number => r.blocks.reduce((a, b) => a + b.minutes, 0);
export const pctText = (x: number): string => `${Math.round(x * 100)}%`;

/** A goal's or block's link: Smashy pages open here, other sites in a new tab. */
export function PracticeLink({ href, children, className = "link" }: { href: string; children: React.ReactNode; className?: string }) {
  if (!href) return null;
  if (isOwnPage(href)) return <Link href={href} className={className}>{children}</Link>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <NewTab />
    </a>
  );
}

/** The cues of the goals being worked on: the few lines to keep in mind. */
export function Cues({ goals, big = false }: { goals: Goal[]; big?: boolean }) {
  const t = useT();
  const cues = goals.filter((g) => !g.done).map((g) => ({ id: g.id, line: g.cue || g.text }));
  if (!cues.length) return <p className="text-sm text-muted">{t("practice.cues.empty")}</p>;
  return (
    <ul className={`flex flex-col ${big ? "gap-3" : "gap-1.5"}`}>
      {cues.map((c) => (
        <li key={c.id} className={`flex gap-2 ${big ? "text-xl font-bold leading-snug sm:text-2xl" : "text-sm font-semibold"}`}>
          <span aria-hidden="true" className="text-brand"><Icon name="chevronRight" /></span>
          <span className="min-w-0 break-words">{c.line}</span>
        </li>
      ))}
    </ul>
  );
}

/** Opens a practice screen in its own small window (for a second monitor); a normal tab where popups are blocked. */
export function popOut(path: "/practice/session" | "/practice/glance", query = "") {
  const size = path === "/practice/glance" ? "width=420,height=640" : "width=560,height=780";
  const w = window.open(`${path}${query}`, path === "/practice/glance" ? "smashy-glance" : "smashy-timer", `popup,${size}`);
  if (!w) window.open(`${path}${query}`, "_self");
}
