"use client";
// The search box and its tabs (round 1625). Before, tapping a tab after typing threw the new words away, and pressing
// Search always went back to the Top tab. It's still a plain GET form underneath: it works before JavaScript loads,
// and every search is a shareable URL.
import Icon from "@/components/ui/Icon";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent, type MouseEvent } from "react";
import TabBar, { type Tab } from "@/components/ui/TabBar";
import { searchHref } from "@/lib/searchHref";

export default function SearchTop({ q, tab, scope, tabs, placeholder, searchLabel, tabsLabel }: { q: string; tab: string; scope?: string; tabs?: Tab[]; placeholder: string; searchLabel: string; tabsLabel: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const shown = useRef(q);
  // Another search was opened (an example, the Back button): the box says what the page is showing.
  useEffect(() => {
    if (shown.current === q) return;
    shown.current = q;
    if (input.current) input.current.value = q;
  }, [q]);

  const go = (to: string) => start(() => router.push(searchHref({ q: input.current?.value ?? q, tab: to, scope })));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    // On a phone the keyboard would stay up over the results.
    if (window.matchMedia("(pointer: coarse)").matches) input.current?.blur();
    go(tab);
  };
  // Words typed but not searched yet go along to the tab. Otherwise the link does its own thing.
  const onTabClick = (e: MouseEvent<HTMLAnchorElement>, to: Tab) => {
    const typed = input.current?.value.trim() ?? q;
    if (typed === q || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(to.key);
  };

  return (
    <>
      <form action="/search" role="search" onSubmit={onSubmit} className="search-bar search-bar-big mx-4 mt-4">
        {scope && <input type="hidden" name="in" value={scope} />}
        {tab !== "top" && <input type="hidden" name="tab" value={tab} />}
        <Icon name="search" className="search-bar-icon" />
        <input
          ref={input}
          name="q"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          defaultValue={q}
          autoFocus={!q}
          required
          minLength={2}
          maxLength={100}
          placeholder={placeholder}
          aria-label={searchLabel}
          className="field min-w-0 flex-1"
        />
        <button aria-busy={pending} className="btn btn-lg btn-primary">{searchLabel}</button>
      </form>
      {tabs && (
        <div className="mt-3">
          <TabBar label={tabsLabel} active={tab} tabs={tabs} onTabClick={onTabClick} />
        </div>
      )}
      {/* The same thin bar a slow link gets (PageMotion.tsx), so a search never seems ignored. */}
      {pending && <div className="page-wait" aria-hidden="true" />}
    </>
  );
}
