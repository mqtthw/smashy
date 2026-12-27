"use client";
// "Match your screen" (round 1663, lib/tapDelay.ts): a ball drops onto a pad once every pulse; tap as it lands, twelve
// times. The middle of the last eight says how late this player's presses arrive on this screen with this button, and
// the power shield trainer takes that off every press. Drawn on the same kind of canvas as the game, so what's
// measured is what the game will have.
import { useCallback, useEffect, useRef, useState } from "react";
import { usePad } from "@/components/arcade/usePad";
import { padEdges } from "@/lib/gamepad";
import { useT } from "@/lib/i18n/client";
import { sharpen } from "@/lib/sharpCanvas";
import { drawFd } from "@/lib/timingArt";
import { PULSE_MS, TAPS, delayFrom, tapOffset } from "@/lib/tapDelay";

const W = 640;
const H = 300;
const PAD_Y = 214;

export default function TapDelay({ color, onDone }: { color: string; onDone: (delay: number) => void }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<number | null>(null);
  const offsets = useRef<number[]>([]);
  const lastTap = useRef(-Infinity);
  const [taps, setTaps] = useState(0);
  const [uneven, setUneven] = useState(false);

  const tap = useCallback((at: number) => {
    if (start.current === null || at - lastTap.current < PULSE_MS / 3) return;
    lastTap.current = at;
    offsets.current.push(tapOffset(start.current, at));
    if (offsets.current.length < TAPS) {
      setTaps(offsets.current.length);
      setUneven(false);
      return;
    }
    const { delay, even } = delayFrom(offsets.current);
    offsets.current = [];
    setTaps(0);
    if (even) onDone(delay);
    else setUneven(true);
  }, [onDone]);

  useEffect(() => {
    let raf = 0;
    const tick = (now: number) => {
      start.current ??= now + PULSE_MS;
      const ctx = canvas.current?.getContext("2d");
      if (ctx) {
        sharpen(ctx, W, H);
        ctx.clearRect(0, 0, W, H);
        drawFd(ctx, W, H, (x) => W / 2 + x * 6, (y) => PAD_Y + 20 - y * 6);
        ctx.fillStyle = "rgba(8,5,32,0.55)"; // the ball is a metronome, not the game's: it stands off the stage
        ctx.fillRect(0, 0, W, H);
        const since = now - start.current;
        const k = (((since % PULSE_MS) + PULSE_MS) % PULSE_MS) / PULSE_MS; // 0 at each landing
        const up = 4 * k * (1 - k);
        const press = Math.max(0, 1 - k * 5);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.45 + press * 0.55;
        ctx.beginPath();
        ctx.roundRect(W / 2 - 62, PAD_Y + press * 5, 124, 20, 10);
        ctx.fill();
        ctx.globalAlpha = 1;
        const y = PAD_Y - 18 - up * 130;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(W / 2, y, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [color]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key === "Tab" || e.key === "Escape" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest(".arcade-stage-toggle")) return;
      e.preventDefault();
      tap(e.timeStamp);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tap]);
  usePad((now, was, at) => {
    if (padEdges(now, was).any) tap(at);
  });

  return (
    <>
      <button
        type="button"
        onPointerDown={(e) => tap(e.timeStamp)}
        onContextMenu={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        aria-label={t("history.arcade.td.press")}
        className="arcade-stage-screen relative block w-full touch-none select-none overflow-hidden rounded border border-white/15 bg-(--inset)"
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute inset-x-3 top-2 text-center text-sm font-bold text-white">{t("history.arcade.td.hint")}</span>
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {Array.from({ length: TAPS }, (_, i) => <span key={i} className={`size-2.5 rounded-full ${i < taps ? "bg-white" : "bg-white/25"}`} />)}
        </span>
      </button>
      <p role="status" className="text-sm font-semibold">{uneven ? t("history.arcade.td.uneven") : t("history.arcade.td.why")}</p>
    </>
  );
}
