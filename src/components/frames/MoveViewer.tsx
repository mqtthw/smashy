"use client";
// The hitbox viewer (round 1689): a move as the game plays it, with every hitbox and hurtbox, played at 12, 30 or 60
// frames a second or stepped through one at a time, and saved as a GIF, a video or a still. Everything happens in the
// browser. `small`: only the moving picture, for a card in a list.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Hint from "@/components/ui/Hint";
import Icon from "@/components/ui/Icon";
import FrameStrip from "@/components/frames/FrameStrip";
import { drawMove, loadPicture, type MovePicture } from "@/components/frames/movePicture";
import { isGrab, type FrameMove } from "@/lib/frameData";
import { inTheAir, PICTURE_BACK as BACK, type Look } from "@/lib/frameShapes";
import { useT } from "@/lib/i18n/client";
import { sharpen } from "@/lib/sharpCanvas";

const W = 480;
const H = 360;
const SPEEDS = [12, 30, 60] as const;

export default function MoveViewer({ src, move, name, file, small = false }: { src: string; move: FrameMove; name: string; file: string; small?: boolean }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [got, setGot] = useState<{ src: string; p: MovePicture | null } | null>(null);
  const [frame, setFrame] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [fps, setFps] = useState<(typeof SPEEDS)[number]>(30);
  const [hurt, setHurt] = useState(true);
  const [saving, setSaving] = useState<"" | "busy" | "fail">("");
  useEffect(() => {
    let live = true;
    loadPicture(src).then((p) => live && setGot({ src, p }));
    return () => {
      live = false;
    };
  }, [src]);
  const p = got?.src === src ? got.p : undefined;
  const total = p?.frames.length ?? move.t ?? 1;
  const air = inTheAir(move);
  const look = useCallback((back?: string): Look => ({ grab: isGrab(move), air, safe: move.v, hurt: hurt && !small, back }), [move, air, hurt, small]);

  // Someone who asked for less motion starts on the first frame it hits, still.
  useEffect(() => {
    if (!p || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = requestAnimationFrame(() => {
      setPlaying(false);
      setFrame(p.hits[0]?.[0] ?? 1);
    });
    return () => cancelAnimationFrame(id);
  }, [p]);
  useEffect(() => {
    if (!playing || !p) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const steps = Math.floor(((now - last) * fps) / 1000);
      if (steps > 0) {
        last += (steps * 1000) / fps;
        // A short pause at the end before it starts over.
        setFrame((f) => (f + Math.min(steps, 3) > total + fps / 3 ? 1 : f + Math.min(steps, 3)));
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, p, fps, total]);
  const shown = Math.min(frame, total);
  // Before the browser paints, so the picture and the frame counter always change together.
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !p) return;
    sharpen(ctx, W, H);
    drawMove(ctx, p, shown, W, H, look());
  }, [p, shown, look]);

  const go = (f: number) => {
    setPlaying(false);
    setFrame(Math.max(1, Math.min(total, f)));
  };
  const keys = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    if (e.key === "ArrowRight") go(shown + 1);
    else if (e.key === "ArrowLeft") go(shown - 1);
    else return;
    e.preventDefault();
  };

  async function save(kind: "gif" | "png" | "video") {
    if (!p) return;
    setPlaying(false);
    setSaving("busy");
    try {
      const c = document.createElement("canvas");
      [c.width, c.height] = [W, H];
      const ctx = c.getContext("2d", { willReadFrequently: kind === "gif" })!;
      let blob: Blob | null = null;
      let ext: string = kind;
      if (kind === "png") {
        [c.width, c.height] = [W * 2, H * 2];
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        drawMove(ctx, p, shown, W, H, look(BACK));
        blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
        ext = `${shown}.png`;
      } else if (kind === "gif") {
        const { makeGif } = await import("@/lib/gif");
        const frames = p.frames.map((_, i) => {
          drawMove(ctx, p, i + 1, W, H, look(BACK));
          return { data: ctx.getImageData(0, 0, W, H).data };
        });
        // Browsers play nothing faster than 2 hundredths a frame.
        blob = new Blob([makeGif(frames, W, H, Math.max(2, Math.round(100 / fps)))], { type: "image/gif" });
      } else {
        const type = ["video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
        if (!type) throw new Error("no recorder");
        drawMove(ctx, p, 1, W, H, look(BACK));
        const rec = new MediaRecorder(c.captureStream(60), { mimeType: type, videoBitsPerSecond: 6_000_000 });
        const bits: Blob[] = [];
        rec.ondataavailable = (e) => bits.push(e.data);
        const done = new Promise((ok) => (rec.onstop = ok));
        rec.start();
        const start = performance.now();
        await new Promise<void>((ok) => {
          const tick = () => {
            const f = Math.floor(((performance.now() - start) * fps) / 1000) + 1;
            if (f > total + 2) return ok();
            drawMove(ctx, p, Math.min(f, total), W, H, look(BACK));
            requestAnimationFrame(tick);
          };
          tick();
        });
        rec.stop();
        await done;
        blob = new Blob(bits, { type: type.split(";")[0] });
        ext = type.startsWith("video/mp4") ? "mp4" : "webm";
      }
      if (!blob) throw new Error("nothing made");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${file}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      setSaving("");
    } catch {
      setSaving("fail");
    }
  }

  const picture = <canvas ref={canvas} width={W} height={H} role="img" aria-label={t("frames.view", { move: name })} className="fr-canvas" />;
  if (small) return p === null ? null : picture;
  if (p === null) return <p className="card p-4 text-sm text-muted">{t("frames.noPicture")}</p>;
  const button = (label: string, icon: React.ReactNode, act: () => void) => (
    <button type="button" aria-label={label} title={label} onClick={act} disabled={!p} className="fr-key">{icon}</button>
  );
  return (
    <div ref={box} className="fr-viewer" onKeyDown={keys}>
      <div className="fr-stage">
        {picture}
        <span className="fr-count">{t("frames.frameOf", { n: shown, total })}</span>
        <span className="fr-corner">
          <Hint>{t("frames.legend")}</Hint>
        </span>
      </div>
      <div className="fr-scrub">
        <FrameStrip move={move} />
        <span aria-hidden="true" className="fr-head" style={{ left: `${((shown - 0.5) / total) * 100}%` }} />
        <input type="range" min={1} max={total} value={shown} onChange={(e) => go(Number(e.target.value))} aria-label={t("frames.numbers")} aria-valuetext={t("frames.frameOf", { n: shown, total })} />
      </div>
      <div className="fr-keys">
        <span className="fr-group">
          {button(t("frames.first"), "|◂", () => go(1))}
          {button(t("frames.prev"), "◂", () => go(shown - 1))}
          <button type="button" onClick={() => { if (!playing && shown >= total) setFrame(1); setPlaying(!playing); }} disabled={!p} className="btn btn-sm btn-primary min-w-20">{playing ? t("frames.pause") : t("frames.play")}</button>
          {button(t("frames.next"), "▸", () => go(shown + 1))}
          {button(t("frames.last"), "▸|", () => go(total))}
        </span>
        <span className="fr-group" role="group" aria-label={t("frames.speed")}>
          {SPEEDS.map((s) => (
            <button key={s} type="button" aria-pressed={fps === s} title={t("frames.speed")} onClick={() => setFps(s)} className="chip">{s}</button>
          ))}
          <button type="button" aria-pressed={hurt} onClick={() => setHurt(!hurt)} className="chip">{t("frames.body")}</button>
          <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())} className="chip fr-full">{t("frames.full")}</button>
        </span>
        <span className="fr-group" aria-live="polite">
          <span className="text-meta text-muted">{t(saving === "busy" ? "frames.saving" : "frames.save")}</span>
          <button type="button" disabled={!p || saving === "busy"} onClick={() => save("gif")} className="btn btn-sm btn-outline"><Icon name="download" /> GIF</button>
          <button type="button" disabled={!p || saving === "busy"} onClick={() => save("video")} className="btn btn-sm btn-outline">{t("frames.saveVideo")}</button>
          <button type="button" disabled={!p || saving === "busy"} onClick={() => save("png")} className="btn btn-sm btn-outline">{t("frames.savePng")}</button>
          {saving === "fail" && <span className="text-meta text-danger">{t("frames.saveFail")}</span>}
        </span>
      </div>
    </div>
  );
}
