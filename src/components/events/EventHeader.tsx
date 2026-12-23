// The top of every tournament page (start.gg, parry.gg, a weekly, one hosted on Smashy): the organizer's banner,
// the logo standing on its edge, the name as they wrote it, then the facts in one row.
import type { ReactNode } from "react";
import Image from "next/image";
import Icon, { type IconName } from "@/components/ui/Icon";

export type EventFact = { icon: IconName; main: ReactNode; sub?: ReactNode };

export default function EventHeader({ banner, logo, badges, title, facts, children }: {
  /** The picture across the top (an image that fills its box). */
  banner?: ReactNode;
  logo?: string | null;
  badges?: ReactNode;
  title: string;
  facts: (EventFact | null | false)[];
  children?: ReactNode;
}) {
  return (
    <header className="ev-head" data-banner={banner ? "" : undefined}>
      {banner && <div className="ev-banner">{banner}</div>}
      <div className="ev-title">
        {logo && <Image src={logo} alt="" width={112} height={112} loading="eager" className="ev-logo" />}
        <div className="min-w-0 flex-1">
          {badges && <div className="mb-1.5 flex flex-wrap items-center gap-1.5">{badges}</div>}
          <h1 className="title-plain text-2xl font-bold">{title}</h1>
        </div>
      </div>
      <ul className="ev-facts">
        {facts.map((f, i) => f && (
          <li key={i}>
            <Icon name={f.icon} />
            <span className="min-w-0">
              <span className="block font-semibold">{f.main}</span>
              {f.sub && <span className="block text-meta text-muted">{f.sub}</span>}
            </span>
          </li>
        ))}
      </ul>
      {children}
    </header>
  );
}
