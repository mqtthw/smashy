"use client";
// What the replay player and the clip player share (round 1043): loading each character's figures, and playing
// frames at 60 a second times the speed, looping between two frames when asked.
import { framePacer } from "@/lib/framePacer";
import { useEffect, useMemo, useState } from "react";
import { holdSheets, preloadSprites } from "@/lib/outlines";
import { loadCostumes } from "@/lib/costume";
import { stageArtImage } from "@/lib/stageDraw";
import { REPLAY_CHARACTERS, loadFigures, replaySheets, type ReplayFigures } from "@/lib/replayFigures";
import type { Watch } from "@/lib/replayWatch";

/** Each character's figures, fetched once (Zelda and Sheik both when a replay switches between them). */
export function useFigures(watch: Watch | null): { figures: Record<number, ReplayFigures | null>; ready: boolean; missing: boolean } {
  const [figures, setFigures] = useState<Record<number, ReplayFigures | null>>({});
  const kinds = useMemo(() => {
    const set = new Set<number>();
    for (const tr of watch?.tracks ?? []) for (let i = 0; i < tr.kind.length; i += 30) if (tr.present[i]) set.add(tr.kind[i]);
    return [...set];
  }, [watch]);
  useEffect(() => {
    let live = true;
    for (const k of kinds) {
      const who = REPLAY_CHARACTERS[k];
      if (!who) continue;
      loadFigures(who).then((f) => live && setFigures((m) => ({ ...m, [k]: f })));
    }
    return () => {
      live = false;
    };
  }, [kinds]);
  const ready = kinds.every((k) => k in figures || !REPLAY_CHARACTERS[k]);
  // The stage's picture (round 1044), loading from the start.
  useEffect(() => {
    stageArtImage(watch?.stage);
    loadCostumes(); // the costume colours (round 1047)
  }, [watch]);
  // The painted sheets this replay will show (round 1042), each character's, downloading as soon as their figures are in.
  useEffect(() => {
    if (!watch) return;
    let pixels = 0;
    for (const [k, f] of Object.entries(figures)) {
      if (!f?.sprites) continue;
      // Round 1140: as the player draws them (thrown poses, held poses, in-between frames), all kept unpacked.
      const need = replaySheets(watch.tracks, f, Number(k));
      pixels += need.size * (f.sprites.size ?? 1024) ** 2;
      holdSheets(pixels);
      preloadSprites(f, need);
    }
    // Leaving the replay lets them go again (round 1144): the hold used to stay for the rest of the visit, so a phone
    // that had watched a replay kept hundreds of megabytes of pictures while the next game loaded its own.
    return () => holdSheets(0);
  }, [watch, figures]);
  return { figures, ready, missing: ready && kinds.some((k) => figures[k] === null) };
}

/**
 * Plays `frames` frames: while `playing`, the frame moves on at 60 a second times `speed`. With a loop [a, b] it goes
 * back to a after b; without one it stops at the end (or, `wrap`, starts again: the clip player).
 */
export function usePlayback(
  frames: number,
  playing: boolean,
  speed: number,
  setFrame: (f: (prev: number) => number) => void,
  setPlaying: (p: boolean) => void,
  loop: [number, number] | null,
  wrap = false,
  /**
   * Drawn straight from the loop (round 1086, Matthew on his iPhone: "it's choppy"): the frame lives in `frame` and the
   * picture is painted with `paint` every game frame, while the page's own state (the cards, the timeline, the clock
   * text) moves only every 4th frame, about 15 times a second, so a phone isn't redrawing the whole page 60 times a second.
   */
  live?: { frame: { current: number }; paint: (f: number) => void },
) {
  useEffect(() => {
    if (!playing || frames < 2) return;
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    let ticks = 0;
    const pace = framePacer(); // whole refreshes of the screen, so a 60 Hz screen moves exactly a frame a paint (round 1134)
    const step = (now: number) => {
      carry += (pace(now - last) / 1000) * 60 * speed; // capped at a quarter second: a backgrounded tab doesn't jump ahead
      last = now;
      const whole = Math.floor(carry + 1e-6); // 1000 / 60 / 1000 x 60 is a hair under 1
      if (whole > 0 && live) {
        carry -= whole;
        const f = live.frame.current;
        let next = f + whole;
        let stop = false;
        if (loop && f <= loop[1] && next > loop[1]) next = loop[0];
        else if (next >= frames - 1) {
          if (wrap) next = loop ? loop[0] : 0;
          else {
            next = frames - 1;
            stop = true;
          }
        }
        live.frame.current = next;
        live.paint(next);
        if (stop || ++ticks % 4 === 0) setFrame(() => next);
        if (stop) {
          setPlaying(false);
          return;
        }
      } else if (whole > 0) {
        carry -= whole;
        setFrame((f) => {
          const next = f + whole;
          if (loop && f <= loop[1] && next > loop[1]) return loop[0];
          if (next >= frames - 1) {
            if (wrap) return loop ? loop[0] : 0;
            setPlaying(false);
            return frames - 1;
          }
          return next;
        });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      // Stopped (paused, a new speed): the page catches up with where the picture is.
      if (live) setFrame(() => live.frame.current);
    };
  }, [playing, frames, speed, setFrame, setPlaying, loop, wrap, live]);
}
