"use client";
// A glossary term that is a property of a move, shown on the move itself (round 1186): the game's own outlines and
// hitboxes for one move that SmashWiki names as an example (lib/glossaryMoves.ts), in the Arcade's move viewer.
// Loaded when the button is pressed.
import Icon from "@/components/ui/Icon";
import { useState } from "react";
import MoveReplay from "@/components/arcade/MoveReplay";
import { characterName } from "@/lib/characters";
import type { TermMove } from "@/lib/glossaryMoves";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { MELEE_MOVES } from "@/lib/meleeMoves.data";

/** The button you pressed is gone: keep the keyboard's place at what replaced it (round 1625). */
const takeFocus = (el: HTMLElement | null) => el?.focus({ preventScroll: true });

export default function GlossaryMove({ move }: { move: TermMove }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const data = MELEE_MOVES[move.who][move.move];
  if (!data) return null;
  const name = t("history.arcade.fq.of", { char: characterName("melee", move.who) ?? move.who, move: t(`history.arcade.mv.${move.move}` as MessageKey) });
  if (!open) {
    return (
      <div className="mt-1">
        <button type="button" className="chip" onClick={() => setOpen(true)}><Icon name="triangleRight" /> {t("people.gl.move", { move: name })}</button>
      </div>
    );
  }
  return (
    <div ref={takeFocus} tabIndex={-1} className="mt-2 flex max-w-xl flex-col gap-1 outline-none">
      <MoveReplay moves={[{ who: move.who, move: move.move, data, label: name }]} />
      <p className="text-meta text-muted">{t("people.gl.moveNote", { move: name })}</p>
    </div>
  );
}
