"use client";

import Icon from "@/components/ui/Icon";
import Hint from "@/components/ui/Hint";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { runAction } from "@/components/ui/Toaster";
import { setMutedWords } from "./actions";
import { useT } from "@/lib/i18n/client";

/** Muted words and phrases: posts with them stay out of your feeds (only you can see this list). */
export default function MutedWords({ words }: { words: string[] }) {
  const t = useT();
  const [list, setList] = useOptimistic(words);
  const [draft, setDraft] = useState("");
  const [, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const save = (next: string[], added?: string) =>
    startTransition(async () => {
      setList(next);
      // Not saved: the list snaps back, so the word goes back in the box instead of being lost.
      if (!(await runAction(() => setMutedWords(next))) && added) setDraft((cur) => cur || added);
    });
  const add = () => {
    const w = draft.trim().toLowerCase();
    if (!w || list.includes(w)) return setDraft("");
    setDraft("");
    save([...list, w], w);
  };
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 flex items-center gap-2 font-semibold">{t("people.muted.title")}<Hint>{t("people.muted.help")}</Hint></legend>
      <div className="flex gap-2">
        <input
          ref={input}
          value={draft}
          maxLength={40}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={t("people.muted.placeholder")}
          aria-label={t("people.muted.aria")}
          className="field min-w-0 flex-1 py-1.5"
        />
        <button type="button" onClick={add} disabled={!draft.trim()} className="btn btn-sm btn-outline">{t("people.muted.mute")}</button>
      </div>
      {list.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("people.muted.title")}>
          {list.map((w) => (
            <li key={w} className="flex items-center gap-1 rounded-[3px] bg-surface-2 pl-3 text-sm">
              <span className="min-w-0 break-all">{w}</span>
              <button type="button" onClick={() => { save(list.filter((x) => x !== w)); input.current?.focus({ preventScroll: true }); }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-muted hover:bg-surface hover:text-foreground" aria-label={t("people.muted.unmute", { word: w })}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
