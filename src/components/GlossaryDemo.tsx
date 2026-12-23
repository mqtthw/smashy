"use client";
// A glossary term shown in a real game (round 1185, Matthew: "Everything should have something for visual learners").
// Where a term has no video to link, tools/glossary-demos found it in a tournament game on Lunar Melee
// (lib/glossaryDemos.data.ts): pressing the button loads that game through Smashy's own replay route and loops the
// stretch in the replay player, the controllers on show, at half speed. Nothing loads until it is pressed. The players are named by
// their characters only, the one doing the technique marked with ▶.
import Icon from "@/components/ui/Icon";
import { useState } from "react";
import { LunarCredit, ReplayQuizClip, fitNames } from "@/components/arcade/replayQuiz";
import type { TermDemo } from "@/lib/glossaryDemos.data";
import { useT } from "@/lib/i18n/client";
import { fetchLunarReplay } from "@/lib/lunar";
import { meleeCharacterName } from "@/lib/lunarCombos";
import { sliceWatch } from "@/lib/replayClip";
import type { Watch } from "@/lib/replayWatch";

const nothing = () => {};
/** The button you pressed is gone: keep the keyboard's place at what replaced it (round 1625). */
const takeFocus = (el: HTMLElement | null) => el?.focus({ preventScroll: true });

export default function GlossaryDemo({ demo, label }: { demo: TermDemo; label: string }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const [shown, setShown] = useState<{ watch: Watch; who: string } | null>(null);
  async function show() {
    setState("loading");
    try {
      const { readForWatching } = await import("@/lib/replayWatch");
      const r = await readForWatching(await fetchLunarReplay(demo.replay));
      if (!("watch" in r)) throw new Error("unreadable");
      const clip = sliceWatch(r.watch, demo.from, demo.to);
      const names: Record<number, string> = {};
      let who = "";
      for (const tr of clip.tracks) {
        const character = meleeCharacterName(tr.character) ?? `P${tr.port}`;
        names[tr.port] = tr.port === demo.port ? `▶ ${character}` : character;
        if (tr.port === demo.port && !tr.follower) who = character;
      }
      setShown({ watch: fitNames(clip, names), who });
    } catch {
      setState("failed");
    }
  }
  if (shown) {
    return (
      <div ref={takeFocus} tabIndex={-1} className="mt-2 flex max-w-xl flex-col gap-1 outline-none">
        <ReplayQuizClip watch={shown.watch} stop={0} revealed loop inputs speed={0.5} onLoaded={nothing} />
        <p className="text-meta text-muted">{t("people.gl.demoNote", { term: label, who: shown.who })}</p>
        <LunarCredit />
      </div>
    );
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <button type="button" className="chip" onClick={show} disabled={state === "loading"}>
        <Icon name="triangleRight" /> {t(state === "loading" ? "people.gl.demoLoading" : "people.gl.demo")}
      </button>
      {state === "failed" && <span role="status" className="text-meta text-muted">{t("people.gl.demoFailed")}</span>}
    </div>
  );
}
