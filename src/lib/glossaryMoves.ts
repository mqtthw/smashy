// Glossary terms that are a property of a move, each with one move to show it on (round 1186). The move is one that
// the term's SmashWiki page itself lists for Melee, never one picked from memory; `source` says where.
// The picture is the game's own outlines and hitboxes (components/GlossaryMove.tsx).
import type { MoveChar, MoveKey } from "./meleeMoves.data";

export type TermMove = { who: MoveChar; move: MoveKey; source: string };

export const TERM_MOVES: Partial<Record<string, TermMove>> = {
  // "List of sex kicks", Super Smash Bros. Melee: "Fox - Neutral aerial, back aerial".
  sexkick: { who: "fox", move: "nair", source: "https://www.ssbwiki.com/Sex_kick" },
};
