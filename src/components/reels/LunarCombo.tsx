"use client";
// One of Lunar Melee's combos in Reels (round 1129, lib/lunarCombos.ts). On screen, the game's replay is fetched
// (through Smashy's replay route, kept by the CDN), cut to the combo with a moment before and after, and played on a
// loop in Smashy's replay clip player. Off screen it's a card, so scrolling past costs nothing. Since round 1152 a
// combo is a reel like any other (saved in the reels table, with likes and comments): ReelFeed and the clip's page use
// these pieces for the player and the details, and their own like, comment, save and share buttons.
import Icon from "@/components/ui/Icon";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import { GAMES } from "@/lib/games";
import { useT } from "@/lib/i18n/client";
import { LUNAR_SITE, fetchLunarReplay, lunarWatchPath } from "@/lib/lunar";
import { LEAD_FRAMES, comboSpan, type ComboSide, type LunarCombo } from "@/lib/lunarCombos";
import { sliceWatch } from "@/lib/replayClip";
import type { Watch } from "@/lib/replayWatch";
import { useViewerLocale, useViewerTimeZone } from "@/lib/viewerTimeZone";
import NewTab from "@/components/ui/NewTab";

const ClipPlayer = dynamic(() => import("@/components/slippi/ClipPlayer"), { ssr: false, loading: () => <div className="aspect-[16/10] w-full rounded-[4px] bg-(--inset)" /> });

/** The combo cut from its game (kept while the page is open, so scrolling back doesn't fetch it again). */
const cut = new Map<string, Promise<Watch | null>>();
function comboWatch(c: LunarCombo): Promise<Watch | null> {
  let got = cut.get(c.id);
  if (!got) {
    got = fetchLunarReplay(c.replayId)
      .then(async (bytes) => {
        const { readForWatching } = await import("@/lib/replayWatch");
        const r = await readForWatching(bytes);
        if (!("watch" in r)) return null;
        const { from, to } = comboSpan(c, r.watch.firstFrame, r.watch.frames);
        return sliceWatch(r.watch, from, to);
      })
      .catch(() => null);
    got.then((w) => w === null && cut.delete(c.id));
    cut.set(c.id, got);
  }
  return got;
}

/** The combo's title ("Ryan: a 125% kill combo on Claire"), in the viewer's language. */
export function lunarComboTitle(t: ReturnType<typeof useT>, combo: LunarCombo): string {
  const who = (s: ComboSide) => s.name ?? s.characterName ?? "?";
  return t(combo.killed ? "media.reels.lunar.killTitle" : "media.reels.lunar.title", { player: who(combo.attacker), damage: Math.round(combo.damage), victim: who(combo.victim) });
}

/** The combo playing (on screen) or a card (off screen), for the player's box in a reel (ReelFeed) or its page. */
export function LunarComboPlayer({ combo, active }: { combo: LunarCombo; active: boolean }) {
  const t = useT();
  const [watch, setWatch] = useState<{ id: string; w: Watch | null } | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!active) return;
    let live = true;
    void comboWatch(combo).then((w) => live && setWatch({ id: combo.id, w }));
    return () => {
      live = false;
    };
  }, [active, combo, tries]);
  const got = watch?.id === combo.id ? watch : null;
  return active && got?.w ? (
    <ClipPlayer key={combo.id} watch={got.w} title={lunarComboTitle(t, combo)} compact />
  ) : (
    <div className="grid aspect-[16/10] w-full place-items-center rounded-[4px] bg-(--inset) text-center text-sm text-white/70">
      {active && got && !got.w ? (
        <div className="flex flex-col items-center gap-3 p-4">
          <span role="alert">{t("media.reels.lunar.failed")}</span>
          <button
            type="button"
            onClick={() => {
              setWatch(null); // back to "getting the game" while it tries
              setTries((n) => n + 1);
            }}
            className="btn btn-sm btn-primary"
          >
            {t("browse.tryAgain")}
          </button>
        </div>
      ) : (
        <span role={active ? "status" : undefined}>{active ? t("media.reels.lunar.loading") : <Icon name="triangleRight" />}</span>
      )}
    </div>
  );
}

/** Whose combo it is, how big, where and when, Lunar's credit, and the links to Lunar's 3D player and the whole game. */
export function LunarComboDetails({ combo }: { combo: LunarCombo }) {
  const t = useT();
  // The visitor's own day: the server's differed for an evening set, and React threw the clip area away and drew it again.
  const timeZone = useViewerTimeZone();
  const locale = useViewerLocale();
  const who = (s: ComboSide) => s.name ?? s.characterName ?? "?";
  const sideLine = (s: ComboSide) => (
    <span className="inline-flex items-center gap-1">
      {s.character && <CharacterIcon game="melee" character={s.character} size={18} />}
      <span className="font-semibold text-white/90">{who(s)}</span>
    </span>
  );
  const day = combo.startAt ? new Date(combo.startAt).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric", timeZone }) : null;
  const chip = "inline-flex min-h-10 items-center rounded-[3px] bg-white/15 px-3 py-1 text-xs sm:min-h-8 font-semibold text-white hover:bg-white/25";
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-white/75">
        <span className="rounded-[2px] bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">{GAMES.melee.short}</span>
        {sideLine(combo.attacker)}
        <span>{t("media.reels.lunar.on")}</span>
        {sideLine(combo.victim)}
        <span>· {[t("media.reels.lunar.hits", { n: combo.hits }), combo.stage, day].filter(Boolean).join(" · ")}</span>
      </p>
      <p className="flex flex-wrap items-center gap-2">
        {/* Round 1149: Lunar's own player runs the real game in 3D; it can't be shown inside Smashy (Lunar forbids
            framing), so this opens it at the combo (`t`: Lunar's frame number, a moment before the first hit). */}
        <a href={`${LUNAR_SITE}/replay?id=${combo.replayId}&t=${Math.max(0, combo.startFrame - LEAD_FRAMES)}`} target="_blank" rel="noopener noreferrer" className={`reel-combo-extra ${chip}`}>
          {t("media.reels.lunar.real3d")}
          <NewTab />
        </a>
        <Link href={lunarWatchPath(combo.replayId)} className={`reel-combo-extra ${chip}`}>
          {t("media.reels.lunar.wholeGame")}
        </Link>
        <a href={`${LUNAR_SITE}/replay?id=${combo.replayId}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-xs text-white/75 hover:underline sm:min-h-8">
          {t("play.watch.lunar.credit")}
          <NewTab />
        </a>
      </p>
    </>
  );
}
