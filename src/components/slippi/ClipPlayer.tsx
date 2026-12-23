"use client";
// A replay clip, playing (round 1043): in a post on the feed, on the clip's own page, and as the replay player's
// preview of a clip being cut. It loops, with play and pause, a frame back or forward, slow motion, a slider, and the
// replay player's review layers (controllers, what each character is doing, trails, the camera); full screen; and a
// video of it to download for sharing outside Smashy. The damage and stocks are drawn on the picture.
import Icon from "@/components/ui/Icon";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { useT } from "@/lib/i18n/client";
import { onCostumes } from "@/lib/costume";
import { onLiveStage } from "@/lib/liveStage";
import { onReplayEffects } from "@/lib/replayEffects";
import { onReplayItems } from "@/lib/replayItems";
import { onReplayPlatform } from "@/lib/replayPlatform";
import { onStageArt } from "@/lib/stageDraw";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { DEFAULT_DRAW, drawReplay, type Cam, type DrawOptions } from "@/lib/replayDraw";
import { downloadFile, recordVideo, videoFormat, videoName } from "@/lib/replayVideo";
import type { Watch } from "@/lib/replayWatch";
import { useFigures, usePlayback } from "./replayHooks";

export const SPEEDS = [0.25, 0.5, 1, 2] as const;
export const speedLabel = (v: number) => (v === 1 ? "1×" : v === 0.5 ? "½×" : v === 0.25 ? "¼×" : `${v}×`);

/** The review layers as switches, shared with the full replay player. */
export function ViewSwitches({ opts, setOpts }: { opts: DrawOptions; setOpts: React.Dispatch<React.SetStateAction<DrawOptions>> }) {
  const t = useT();
  const sw = (key: "inputs" | "actions" | "trails" | "hitboxes", label: string) => (
    <button type="button" aria-pressed={opts[key]} onClick={() => setOpts((o) => ({ ...o, [key]: !o[key] }))} className={`chip py-1 ${opts[key] ? "" : "opacity-70"}`}>
      {opts[key] ? <><Icon name="check" /> </> : ""}
      {label}
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("play.watch.show")}>
        {sw("inputs", t("play.watch.inputs"))}
        {sw("actions", t("play.watch.actions"))}
        {sw("trails", t("play.watch.trails"))}
        {sw("hitboxes", t("play.watch.hitboxes"))}
      </div>
      <DetailSwitch />
    </div>
  );
}

/** `compact` (round 1129, Reels): only the picture and the slider; a tap on the picture plays and pauses. */
export default function ClipPlayer({ watch, title, autoPlay = true, compact = false }: { watch: Watch; title: string; autoPlay?: boolean; compact?: boolean }) {
  const t = useT();
  const { figures, ready, missing } = useFigures(watch);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<number>(1);
  const [opts, setOpts] = useState<DrawOptions>({ ...DEFAULT_DRAW, hud: true });
  const [recording, setRecording] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const cam = useRef<Cam>(null);
  const stop = useRef<AbortController | null>(null);

  // The frame the picture shows, moved every game frame by playback while the state follows ~15 times a second (round
  // 1086, as the replay player does).
  const shown = useRef(frame);
  useEffect(() => {
    shown.current = frame;
  }, [frame]);
  const drawAt = useCallback((f: number) => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cam.current = drawReplay(ctx, W, H, watch, f, figures, cam.current, opts);
  }, [watch, figures, opts]);
  const draw = useCallback(() => drawAt(shown.current), [drawAt]);
  useEffect(() => drawAt(frame), [drawAt, frame]);
  const live = useMemo(() => ({ frame: shown, paint: drawAt }), [drawAt]);
  usePlayback(watch.frames, playing && ready, speed, setFrame, setPlaying, null, true, live);
  useEffect(() => {
    window.addEventListener("resize", draw);
    const stopArt = onStageArt(draw); // the stage's picture arriving
    const stopLive = onLiveStage(draw); // a live stage's files arriving (round 1060)
    const stopEffects = onReplayEffects(draw); // a character's move effects arriving (round 1094)
    const stopItems = onReplayItems(draw); // the projectiles' pictures arriving (round 1102)
    const stopPlatform = onReplayPlatform(draw); // the respawn platform's picture (round 1195)
    const stopCostumes = onCostumes(draw); // and the costume colours
    return () => {
      window.removeEventListener("resize", draw);
      stopArt();
      stopLive();
      stopEffects();
      stopItems();
      stopPlatform();
      stopCostumes();
    };
  }, [draw]);
  useEffect(() => () => stop.current?.abort(), []);

  const step = (d: number) => {
    setPlaying(false);
    setFrame((f) => Math.max(0, Math.min(watch.frames - 1, f + d)));
  };
  const fullScreen = () => {
    const el = box.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  };
  const canRecord = typeof window !== "undefined" && !!videoFormat();
  const record = async () => {
    setError(null);
    setPlaying(false);
    setRecording(0);
    stop.current = new AbortController();
    try {
      const { blob, ext } = await recordVideo(watch, figures, opts, 0, watch.frames - 1, setRecording, stop.current.signal);
      downloadFile(blob, videoName(title, ext));
    } catch (e) {
      if ((e as Error).message !== "stopped") setError(t("play.clip.videoFailed"));
    } finally {
      setRecording(null);
      stop.current = null;
    }
  };

  return (
    <div ref={box} className="arcade-play-area flex flex-col gap-2 bg-(--inset) [&:fullscreen]:justify-center [&:fullscreen]:p-3" style={{ "--tile": "#ffd447" } as React.CSSProperties} data-no-swipe>
      <div className="relative overflow-hidden rounded-lg border border-white/15">
        <canvas
          ref={canvas}
          className="block aspect-[16/10] w-full cursor-pointer"
          role="img"
          aria-label={t("play.watch.canvas", { stage: watch.stageName })}
          onClick={() => setPlaying((p) => !p)}
        />
        {!ready && <p className="absolute inset-0 grid place-items-center text-meta text-muted">{t("play.watch.loadingFigures")}</p>}
      </div>
      {missing && <p className="text-meta text-muted">{t("play.watch.noFigures")}</p>}
      <input
        type="range"
        min={0}
        max={watch.frames - 1}
        value={frame}
        onChange={(e) => {
          setPlaying(false);
          setFrame(Number(e.target.value));
        }}
        aria-label={t("play.watch.position")}
        className="w-full"
      />
      {!compact && (<>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className="btn btn-sm btn-outline" aria-label={t("play.watch.back")} onClick={() => step(-1)}><Icon name="chevronLeft" /></button>
        <button type="button" className="btn btn-sm btn-primary min-w-20" onClick={() => setPlaying((p) => !p)}>
          {playing ? t("play.watch.pause") : t("play.watch.play")}
        </button>
        <button type="button" className="btn btn-sm btn-outline" aria-label={t("play.watch.forward")} onClick={() => step(1)}><Icon name="chevronRight" /></button>
        <div className="arcade-seg" role="group" aria-label={t("play.watch.speed")}>
          {SPEEDS.map((v) => (
            <button key={v} type="button" aria-pressed={speed === v} onClick={() => setSpeed(v)}>
              {speedLabel(v)}
            </button>
          ))}
        </div>
        <span className="text-meta tabular-nums text-muted">{t("play.clip.at", { s: (frame / 60).toFixed(2), total: (watch.frames / 60).toFixed(1) })}</span>
        <button type="button" className="btn btn-sm btn-outline ml-auto" onClick={fullScreen} aria-label={t("play.watch.fullScreen")} title={t("play.watch.fullScreen")}><Icon name="expand" /></button>
      </div>
      <ViewSwitches opts={opts} setOpts={setOpts} />
      {canRecord && (
        <div className="flex flex-wrap items-center gap-2">
          {recording === null ? (
            <button type="button" className="btn btn-sm btn-outline" onClick={record} disabled={!ready}>
              <Icon name="download" /> {t("play.clip.video")}
            </button>
          ) : (
            <>
              <span className="text-meta" role="status">{t("play.clip.recording", { n: Math.round(recording * 100) })}</span>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => stop.current?.abort()}>{t("common.cancel")}</button>
            </>
          )}
          {error && <span className="text-meta text-danger" role="alert">{error}</span>}
        </div>
      )}
      </>)}
    </div>
  );
}
