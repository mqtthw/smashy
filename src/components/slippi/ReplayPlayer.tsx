"use client";
// The replay player (round 1040, Matthew's friend: "U should add a slippi ... [replay viewer] lets u view replays for
// melee"; Matthew: "make it look complete from day one"). Drop in one Slippi replay and watch it: every character
// painted from the game in every move (lib/replayFigures.ts, round 1042), on the stage's real shape, with damage,
// stocks, the clock, shields and projectiles. Read in the browser: nothing is uploaded.
//
// Round 1043 (Matthew: "improve the replay player to include everything a player could ask for; for analysis and vod
// review as well as sharing gameplay, and allow users to create clips from a replay and be able to post them to the
// feed, save them"): a timeline of the whole game (damage lines, punishes, lost stocks, notes); jumping between
// punishes, filtered by player or kills; slow motion to 2×, frame steps, looping a stretch; each player's controller,
// what each character is doing and for how many frames, movement trails; the camera on everyone, the whole stage or
// one player, and zoom; full screen; notes kept in the browser with the replay; and clips: mark a start and an end (or
// clip a punish), then save it to My clips, post it to the feed, or download it as a video. The drawing is shared
// with the feed's clip player (lib/replayDraw.ts).
import Icon from "@/components/ui/Icon";
import { countMisses } from "@/lib/drawMisses";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveReplayClip } from "@/app/replays/clip-actions";
import { useT } from "@/lib/i18n/client";
import { onCostumes } from "@/lib/costume";
import { onLiveStage } from "@/lib/liveStage";
import { onReplayEffects } from "@/lib/replayEffects";
import { onReplayItems } from "@/lib/replayItems";
import { onReplayPlatform } from "@/lib/replayPlatform";
import LunarLoader from "./LunarLoader";
import { onStageArt } from "@/lib/stageDraw";
import { colourOf, encodeClip, MAX_CLIP_FRAMES, sliceWatch } from "@/lib/replayClip";
import { DEFAULT_DRAW, PORT_INK, actionLabel, drawReplay, replayPicturesIn, type Cam, type CameraMode, type DrawOptions } from "@/lib/replayDraw";
import { figurePick } from "@/lib/replayFigures";
import { clipAround, clipRange, gameTime, jumpTo, keepMoment, momentAt, notesKey, readNotes, type MomentFilter, type Note } from "@/lib/replayReview";
import { downloadFile, recordVideo, videoFormat, videoName } from "@/lib/replayVideo";
import type { ReplayEvent, Watch } from "@/lib/replayWatch";
import { maybeSignedIn } from "@/lib/supabase/lazy";
import { useStoredState } from "@/lib/useStoredState";
import { SPEEDS, ViewSwitches, speedLabel } from "./ClipPlayer";
import { PostClipForm } from "./ClipTools";
import ReplayTimeline from "./ReplayTimeline";
import MoveLanes from "./MoveLanes";
import { useFigures, usePlayback } from "./replayHooks";

export default function ReplayPlayer() {
  const t = useT();
  const [watch, setWatch] = useState<Watch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  // The game's HUD on the picture (round 1045), as in the game; the cards under it say more.
  const [opts, setOpts] = useState<DrawOptions>({ ...DEFAULT_DRAW, hud: true });
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // The clip being cut: its two marks, and whether playback loops between them.
  const [markA, setMarkA] = useState<number | null>(null);
  const [markB, setMarkB] = useState<number | null>(null);
  const [looping, setLooping] = useState(false);
  const [filter, setFilter] = useState<MomentFilter>({ port: null, killsOnly: false });
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const cam = useRef<Cam>(null);
  const { figures, ready, missing } = useFigures(watch);

  async function open(file: File | undefined) {
    if (!file) return;
    setError(null);
    setLoading(true);
    setPlaying(false);
    try {
      const { readForWatching } = await import("@/lib/replayWatch");
      const res = await readForWatching(await file.arrayBuffer());
      if ("error" in res) {
        // A wrong file leaves the replay being watched where it was (round 1625), with its clip marks.
        setError(t(res.error === "notSlippi" ? "play.watch.notSlippi" : "play.watch.unreadable"));
        return;
      }
      setFileName(file.name);
      cam.current = null;
      setMarkA(null);
      setMarkB(null);
      setLooping(false);
      setFilter({ port: null, killsOnly: false });
      setWatch(res.watch);
      // Start where the players can move (frame -39 in the replay's count), or at the start for odd replays.
      setFrame(Math.max(0, Math.min(res.watch.frames - 1, -39 - res.watch.firstFrame)));
      setPlaying(true);
    } catch {
      setError(t("play.watch.unreadable"));
    } finally {
      setLoading(false);
    }
  }

  // The clip's range, kept the same between draws while the marks don't move (playback restarts when it changes).
  const range = useMemo(() => {
    const m = clipRange(markA, markB);
    return "range" in m ? m.range : null;
  }, [markA, markB]);

  // The frame the picture shows, which playback moves every game frame while the page's state follows ~15 times a
  // second (round 1086); a seek or step (the state changing) moves it too.
  const shown = useRef(frame);
  useEffect(() => {
    shown.current = frame;
  }, [frame]);
  // Drawn ahead off screen before it's shown (round 1134, Matthew: "the graphics look very strange and choppy when a
  // replay is first loading"): every 8th frame of the first eight seconds, again every quarter second, until a pass
  // needs nothing that's still loading (lib/drawMisses.ts: the painted characters and their costumes, the stage, the
  // live stage, effects), or eight seconds have gone by on a slow connection. Until then the screen stays dark with
  // "Loading", instead of outlines and pieces popping in while it plays.
  const [warmFor, setWarmFor] = useState<Watch | null>(null);
  const warm = !!watch && warmFor === watch;
  const latest = useRef({ figures, opts });
  useEffect(() => {
    latest.current = { figures, opts };
  }, [figures, opts]);
  useEffect(() => {
    if (!watch || !ready) return;
    const probe = document.createElement("canvas");
    probe.width = 320;
    probe.height = 200;
    const ctx = probe.getContext("2d");
    const start = shown.current;
    const end = Math.min(watch.frames - 1, start + 480);
    const began = performance.now();
    let timer = 0;
    const check = () => {
      if (!ctx) return setWarmFor(watch);
      const { figures: figs, opts: o } = latest.current;
      let view: Cam = null;
      const misses = countMisses(() => {
        for (let f = start; f <= end; f += 8) view = drawReplay(ctx, 320, 200, watch, f, figs, view, o);
      });
      // Round 1140 (Matthew: "smooth without chops or missing textures"): and every picture of the first twenty
      // seconds is in (the rest keep loading in the order they're shown, and playing waits for them: see buffering).
      const all = misses === 0 && replayPicturesIn(watch, figs, start, start + 1200);
      if (all || performance.now() - began > 20000) setWarmFor(watch);
      else timer = window.setTimeout(check, 250);
    };
    timer = window.setTimeout(check, 0);
    return () => clearTimeout(timer);
  }, [watch, ready]); // not again when a view switch changes: only for a new replay
  const drawAt = useCallback((f: number) => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !watch) return;
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!warm) {
      ctx.clearRect(0, 0, W, H); // dark (the box's own colour) with "Loading" over it until the first seconds are ready
      return;
    }
    cam.current = drawReplay(ctx, W, H, watch, f, figures, cam.current, opts);
  }, [watch, figures, opts, warm]);
  const draw = useCallback(() => drawAt(shown.current), [drawAt]);
  useEffect(() => drawAt(frame), [drawAt, frame]);
  const live = useMemo(() => ({ frame: shown, paint: drawAt }), [drawAt]);
  // Round 1140: while playing, if the next three seconds' pictures aren't all in yet, it waits for them (as a video
  // buffers) instead of drawing characters as outlines; checked five times a second.
  const [buffering, setBuffering] = useState(false);
  useEffect(() => {
    if (!watch || !warm || !playing) return; // a stale "waiting" is checked again within a fifth of a second
    const id = window.setInterval(() => {
      const f = shown.current;
      setBuffering(!replayPicturesIn(watch, latest.current.figures, f, f + 180));
    }, 200);
    return () => clearInterval(id);
  }, [watch, warm, playing]);
  usePlayback(watch?.frames ?? 0, playing && ready && warm && !buffering, speed, setFrame, setPlaying, looping ? range : null, false, live);
  // A replay just opened (round 1073): if its controls are below what's on screen (a phone, above the bottom bar),
  // bring them up, without scrolling the top of the picture away. Once per replay, so it never fights the reader.
  useEffect(() => {
    if (!watch) return;
    const id = requestAnimationFrame(() => {
      const el = box.current;
      if (!el) return;
      const bar = window.innerWidth < 768 ? 88 : 0; // the site's bottom bar on phones (4.5rem and the safe area)
      const r = el.getBoundingClientRect();
      const over = r.bottom - (window.innerHeight - bar);
      if (over > 0) window.scrollBy({ top: Math.min(over + 8, Math.max(0, r.top - 8)), behavior: "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [watch]);
  useEffect(() => {
    window.addEventListener("resize", draw);
    const stopArt = onStageArt(draw); // the stage's picture arriving
    const stopLive = onLiveStage(draw); // a live stage's files arriving (round 1060)
    const stopEffects = onReplayEffects(draw); // a character's move effects arriving (round 1094)
    const stopItems = onReplayItems(draw); // the projectiles' pictures arriving (round 1102)
    const stopPlatform = onReplayPlatform(draw); // the respawn platform's picture (round 1195)
    const stopCostumes = onCostumes(draw); // and the costume colours
    document.addEventListener("fullscreenchange", draw);
    return () => {
      window.removeEventListener("resize", draw);
      stopArt();
      stopLive();
      stopEffects();
      stopItems();
      stopPlatform();
      stopCostumes();
      document.removeEventListener("fullscreenchange", draw);
    };
  }, [draw]);

  const seek = useCallback(
    (f: number) => {
      if (!watch) return;
      setPlaying(false);
      setFrame(Math.max(0, Math.min(watch.frames - 1, f)));
    },
    [watch],
  );
  const jump = useCallback(
    (dir: 1 | -1) => {
      if (!watch) return;
      const to = jumpTo(watch.events, frame, dir, filter);
      if (to !== null) {
        setFrame(to);
        setPlaying(true);
      }
    },
    [watch, frame, filter],
  );
  const fullScreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else box.current?.requestFullscreen?.().catch(() => {});
  };

  // Keys: space plays and pauses; the arrows step a frame (Shift: a second); J and L jump between punishes; [ and ]
  // mark a clip; F is full screen.
  useEffect(() => {
    if (!watch) return;
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range"))) return;
      // The camera's zoom keeps its own arrow keys, and Space presses a button reached with Tab (round 1625).
      if (el?.dataset.ownKeys !== undefined && e.key.startsWith("Arrow")) return;
      if (e.key === " " && el?.matches("button:focus-visible, summary:focus-visible, a:focus-visible")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (k === "ArrowRight" || k === "ArrowLeft") {
        e.preventDefault();
        seek(frame + (k === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 60 : 1));
      } else if (k === "j" || k === "J") jump(-1);
      else if (k === "l" || k === "L") jump(1);
      else if (k === "[") setMarkA(frame);
      else if (k === "]") setMarkB(frame);
      else if (k === "f" || k === "F") fullScreen();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [watch, frame, seek, jump]);

  const people = useMemo(() => watch?.tracks.filter((tr) => !tr.follower) ?? [], [watch]);
  const nameOf = (port: number) => people.find((p) => p.port === port)?.name ?? `P${port}`;
  const inkOf = (port: number) => {
    const p = people.find((q) => q.port === port);
    return p ? PORT_INK[colourOf(p)] : undefined;
  };

  // Notes, kept in this browser with this replay.
  const [notesStored, setNotesStored] = useStoredState(watch ? notesKey(watch) : "replay.notes.none", "[]");
  const notes = useMemo(() => readNotes(notesStored), [notesStored]);
  const [noteText, setNoteText] = useState("");
  const saveNotes = (list: Note[]) => setNotesStored(JSON.stringify(list));

  return (
    <div className="flex flex-col gap-3">
      {/* Opened on one of Lunar Melee's games (round 1111, ?lunar=): it's fetched and handed to open(). */}
      <Suspense fallback={null}>
        <LunarLoader onFile={open} />
      </Suspense>
      <label
        className={`card has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)] flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed text-center ${watch ? "p-2" : "p-4"} ${dragging ? "border-white/60" : "border-white/15"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          open(e.dataTransfer.files?.[0]);
        }}
      >
        <span className={`btn ${watch ? "btn-sm btn-outline" : "btn-md btn-primary"}`}>{t("play.watch.choose")}</span>
        <span className="text-meta text-muted">{fileName ?? t("play.watch.hint")}</span>
        <input type="file" accept=".slp" className="sr-only" onChange={(e) => (void open(e.target.files?.[0]), (e.target.value = ""))} />
      </label>
      {!watch && <p className="text-meta text-muted">{t("play.replays.private")}</p>}
      {loading && <p className="text-meta text-muted" role="status">{t("play.watch.reading")}</p>}
      {error && <p className="text-meta text-danger" role="alert">{error}</p>}

      {watch && (
        <div className="arcade-play-area flex flex-col gap-3" style={{ "--tile": "#ffd447" } as React.CSSProperties} data-no-swipe>
          <div ref={box} className="flex flex-col gap-2 bg-(--inset) [&:fullscreen]:justify-center [&:fullscreen]:p-3">
            <div className="relative overflow-hidden rounded-lg border border-white/15">
              {/* Never taller than the screen less room for the controls (round 1070: a phone on its side), the view wider instead.
                  12rem, not 9 (round 1076): with 9 the play and speed buttons sat just below the screen's edge. */}
              <canvas
                ref={canvas}
                className="block aspect-[4/3] max-h-[calc(100dvh-12rem)] w-full cursor-pointer sm:aspect-[16/10] [:fullscreen_&]:aspect-auto [:fullscreen_&]:h-[78vh] [:fullscreen_&]:max-h-none"
                aria-label={t("play.watch.canvas", { stage: watch.stageName })}
                role="img"
                onClick={() => setPlaying((p) => !p)}
              />
              {!(ready && warm) && <p className="absolute inset-0 grid place-items-center text-meta text-muted" role="status">{t("play.watch.loadingFigures")}</p>}
              {ready && warm && playing && buffering && <p className="absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 text-meta text-muted" role="status">{t("play.watch.loadingFigures")}</p>}
            </div>

            <ReplayTimeline watch={watch} frame={frame} onSeek={seek} range={range} notes={notes} label={t("play.watch.timeline")} />
            {/* Round 1530: what each player did around now (NEO!-inspired, facts only). */}
            <MoveLanes watch={watch} people={people} figures={figures} frame={frame} onSeek={seek} label={t("play.watch.lanes")} />
            <input type="range" min={0} max={watch.frames - 1} value={frame} onChange={(e) => seek(Number(e.target.value))} aria-label={t("play.watch.position")} aria-valuetext={gameTime(frame, watch.firstFrame)} className="h-6 w-full" />

            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" className="btn btn-md btn-outline" aria-label={t("play.watch.prev")} title={t("play.watch.prev")} onClick={() => jump(-1)}><Icon name="skipBack" /></button>
              <button type="button" className="btn btn-md btn-outline" aria-label={t("play.watch.back")} onClick={() => seek(frame - 1)}><Icon name="chevronLeft" /></button>
              <button type="button" className="btn btn-md btn-primary min-w-24" onClick={() => (frame >= watch.frames - 1 ? (setFrame(range?.[0] ?? 0), setPlaying(true)) : setPlaying((p) => !p))}>
                {playing ? t("play.watch.pause") : t("play.watch.play")}
              </button>
              <button type="button" className="btn btn-md btn-outline" aria-label={t("play.watch.forward")} onClick={() => seek(frame + 1)}><Icon name="chevronRight" /></button>
              <button type="button" className="btn btn-md btn-outline" aria-label={t("play.watch.next")} title={t("play.watch.next")} onClick={() => jump(1)}><Icon name="skipForward" /></button>
              <div className="arcade-seg" role="group" aria-label={t("play.watch.speed")}>
                {SPEEDS.map((v) => (
                  <button key={v} type="button" aria-pressed={speed === v} onClick={() => setSpeed(v)}>
                    {speedLabel(v)}
                  </button>
                ))}
              </div>
              <span className="text-meta tabular-nums text-muted">
                {gameTime(frame, watch.firstFrame, true)} · {t("play.watch.frame", { n: frame + watch.firstFrame })}
              </span>
              <button type="button" className="btn btn-md btn-outline ml-auto" onClick={fullScreen} aria-label={t("play.watch.fullScreen")} title={t("play.watch.fullScreen")}><Icon name="expand" /></button>
            </div>
          </div>
          {!watch.stage && <p className="text-meta text-muted">{t("play.watch.noStage", { stage: watch.stageName })}</p>}
          {missing && <p className="text-meta text-muted">{t("play.watch.noFigures")}</p>}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {people.map((tr) => {
              const col = PORT_INK[colourOf(tr)];
              const doing = actionLabel(figurePick(figures[tr.kind[frame]] ?? null, watch.tracks, tr, frame)?.anim);
              return (
                <div key={tr.port} className="card flex flex-col gap-0.5 p-2" style={{ borderLeft: `4px solid ${col}` }}>
                  <span className="truncate text-meta font-bold">
                    P{tr.port} · {tr.name}
                  </span>
                  <span className="text-2xl font-black tabular-nums" style={{ color: col }}>
                    {tr.present[frame] ? `${Math.floor(tr.percent[frame])}%` : "–"}
                  </span>
                  <span className="text-meta text-muted" role="img" aria-label={t("play.watch.stocks", { n: tr.stocks[frame] })}>
                    {Array.from({ length: tr.stocks[frame] }, (_, i) => <Icon key={i} name="dot" />)}
                  </span>
                  {doing && tr.present[frame] ? (
                    <span className="truncate text-meta tabular-nums text-muted">
                      {t("play.watch.doing")}: {doing} · {Math.max(1, Math.floor(tr.counter[frame]) + 1)}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>

          <section className="card flex flex-col gap-2 p-3">
            <ViewSwitches opts={opts} setOpts={setOpts} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-meta font-semibold">{t("play.watch.camera")}</span>
              <div className="arcade-seg" role="group" aria-label={t("play.watch.camera")}>
                {(["follow", "stage", ...people.map((p) => p.port)] as CameraMode[]).map((c) => (
                  <button key={String(c)} type="button" aria-pressed={opts.camera === c} onClick={() => setOpts({ ...opts, camera: c })}>
                    {c === "follow" ? t("play.watch.camFollow") : c === "stage" ? t("play.watch.camStage") : `P${c}`}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-meta">
                {t("play.watch.zoom")}
                <input type="range" data-own-keys="" min={0.6} max={2} step={0.1} value={opts.zoom} onChange={(e) => setOpts({ ...opts, zoom: Number(e.target.value) })} className="w-28" />
              </label>
            </div>
          </section>

          <ClipMaker
            watch={watch}
            figures={figures}
            opts={opts}
            ready={ready}
            markA={markA}
            markB={markB}
            frame={frame}
            setMarkA={setMarkA}
            setMarkB={setMarkB}
            looping={looping}
            setLooping={setLooping}
            preview={() => {
              if (!range) return;
              setLooping(true);
              setFrame(range[0]);
              setPlaying(true);
            }}
          />

          <section className="card flex flex-col gap-2 p-3">
            <h2 className="text-meta font-semibold uppercase tracking-wide text-muted">{t("play.watch.moments")}</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" className="chip py-1" aria-pressed={filter.port === null} onClick={() => setFilter({ ...filter, port: null })}>{t("play.watch.everyone")}</button>
              {people.map((p) => (
                <button key={p.port} type="button" className="chip py-1" aria-pressed={filter.port === p.port} onClick={() => setFilter({ ...filter, port: p.port })} style={{ color: PORT_INK[colourOf(p)] }}>
                  {p.name}
                </button>
              ))}
              <button type="button" className="chip py-1" aria-pressed={filter.killsOnly} onClick={() => setFilter({ ...filter, killsOnly: !filter.killsOnly })}>{t("play.watch.killsOnly")}</button>
            </div>
            <p className="text-meta text-muted">{t("play.watch.momentsHint")}</p>
            <MomentList
              events={watch.events.filter((e) => keepMoment(e, filter))}
              frames={watch.frames}
              firstFrame={watch.firstFrame}
              current={frame}
              nameOf={nameOf}
              inkOf={inkOf}
              onWatch={(f) => {
                setFrame(f);
                setPlaying(true);
              }}
              onClip={(a, b) => {
                setMarkA(a);
                setMarkB(b);
                setLooping(true);
                setFrame(a);
                setPlaying(true);
              }}
            />
          </section>

          <section className="card flex flex-col gap-2 p-3">
            <h2 className="text-meta font-semibold uppercase tracking-wide text-muted">{t("play.watch.notes")}</h2>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!noteText.trim()) return;
                saveNotes([...notes, { frame, text: noteText.trim().slice(0, 280) }].sort((a, b) => a.frame - b.frame));
                setNoteText("");
              }}
            >
              <input value={noteText} onChange={(e) => setNoteText(e.target.value)} maxLength={280} placeholder={t("play.watch.notePlaceholder")} aria-label={t("play.watch.notePlaceholder")} className="field min-w-0 flex-1" />
              <button type="submit" className="btn btn-md btn-outline shrink-0" disabled={!noteText.trim()}>
                {t("play.watch.addNote", { t: gameTime(frame, watch.firstFrame) })}
              </button>
            </form>
            {notes.length > 0 && (
              <ul className="flex flex-col gap-1">
                {notes.map((n, i) => (
                  <li key={`${n.frame}-${i}`} className="flex items-start gap-2 text-sm">
                    <button type="button" className="shrink-0 font-semibold tabular-nums text-brand" onClick={() => seek(n.frame)}>
                      {gameTime(n.frame, watch.firstFrame)}
                    </button>
                    <span className="min-w-0 flex-1 break-words">{n.text}</span>
                    <button type="button" className="-my-1 min-h-8 min-w-8 shrink-0 text-meta text-muted" aria-label={t("play.watch.removeNote")} onClick={() => saveNotes(notes.filter((_, j) => j !== i))}><Icon name="close" /></button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-meta text-muted">{t("play.watch.notesHint")}</p>
          </section>

          <p className="text-meta text-muted">{t("play.watch.keys")}</p>
          <p className="text-meta text-muted">{t("play.replays.private")}</p>
        </div>
      )}
    </div>
  );
}

/** The punishes and lost stocks, each a button to watch it, punishes with "Clip this". */
function MomentList({
  events, frames, firstFrame, current, nameOf, inkOf, onWatch, onClip,
}: {
  events: ReplayEvent[];
  frames: number;
  firstFrame: number;
  current: number;
  nameOf: (port: number) => string;
  inkOf: (port: number) => string | undefined;
  onWatch: (frame: number) => void;
  onClip: (a: number, b: number) => void;
}) {
  const t = useT();
  if (!events.length) return <p className="text-meta text-muted">{t("play.watch.noMoments")}</p>;
  return (
    <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-1">
      {events.map((e, i) => {
        const at = momentAt(e);
        const here = e.kind === "punish" ? current >= e.start - 45 && current <= e.end : Math.abs(current - at) < 60;
        return (
          <li key={i} className={`flex items-center gap-2 rounded-md px-2 py-1 text-sm ${here ? "bg-white/10" : ""}`}>
            <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => onWatch(e.kind === "punish" ? Math.max(0, e.start - 45) : Math.max(0, at - 90))}>
              <span className="shrink-0 tabular-nums text-muted">{gameTime(at, firstFrame)}</span>
              {e.kind === "punish" ? (
                <>
                  <span className="shrink-0 font-bold" style={{ color: inkOf(e.attacker) }}>{nameOf(e.attacker)}</span>
                  <span className={`truncate ${e.killed ? "font-semibold" : "text-muted"}`}>
                    {e.killed ? <><Icon name="star" filled /> </> : ""}
                    {t(e.killed ? "play.watch.kill" : "play.watch.punish", { moves: e.moves, damage: e.damage })}
                  </span>
                </>
              ) : (
                <>
                  <span className="shrink-0 font-bold" style={{ color: inkOf(e.port) }}>{nameOf(e.port)}</span>
                  <span className="truncate text-muted">{t("play.watch.stockLost")}</span>
                </>
              )}
            </button>
            {e.kind === "punish" && (
              <button type="button" className="shrink-0 text-meta font-semibold text-brand" onClick={() => onClip(...clipAround(e, frames))}>
                <Icon name="scissors" /> {t("play.watch.clipFromPunish")}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Cutting a clip: its start and end, looping it, its name, then save (and post), or download a video. */
function ClipMaker(props: {
  watch: Watch;
  figures: ReturnType<typeof useFigures>["figures"];
  opts: DrawOptions;
  ready: boolean;
  markA: number | null;
  markB: number | null;
  frame: number;
  setMarkA: (f: number | null) => void;
  setMarkB: (f: number | null) => void;
  looping: boolean;
  setLooping: (v: boolean) => void;
  preview: () => void;
}) {
  const { watch, markA, markB, frame } = props;
  const t = useT();
  const [title, setTitle] = useState("");
  const [saved, setSaved] = useState<{ id: string; title: string; key: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const stop = useRef<AbortController | null>(null);
  const signedIn = typeof window !== "undefined" && maybeSignedIn();
  const canRecord = typeof window !== "undefined" && !!videoFormat();
  const marked = clipRange(markA, markB);
  const range = "range" in marked ? marked.range : null;
  // A new start or end is a new clip: what was saved belongs to the old marks.
  const key = range ? range.join("-") : "";
  const savedNow = saved && saved.key === key ? saved : null;
  useEffect(() => () => stop.current?.abort(), []);

  const problem = "problem" in marked && marked.problem !== "missing" ? t(marked.problem === "long" ? "play.watch.clipTooLong" : "play.watch.clipTooShort", { n: MAX_CLIP_FRAMES / 60 }) : null;
  const defaultTitle = () => watch.tracks.filter((tr) => !tr.follower).map((tr) => tr.name).join(" vs ") + ` · ${watch.stageName}`;

  return (
    <section className="card flex flex-col gap-2 p-3">
      <h2 className="text-meta font-semibold uppercase tracking-wide text-muted"><Icon name="scissors" /> {t("play.watch.clip")}</h2>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className="btn btn-sm btn-outline" onClick={() => props.setMarkA(frame)}>[ {t("play.watch.clipStart")}</button>
        <button type="button" className="btn btn-sm btn-outline" onClick={() => props.setMarkB(frame)}>{t("play.watch.clipEnd")} ]</button>
        {range && (
          <>
            <span className="text-meta tabular-nums">
              {t("play.watch.clipRange", { from: gameTime(range[0], watch.firstFrame, true), to: gameTime(range[1], watch.firstFrame, true), len: ((range[1] - range[0] + 1) / 60).toFixed(1) })}
            </span>
            <button type="button" className="btn btn-sm btn-primary" onClick={props.preview}><Icon name="triangleRight" /> {t("play.watch.clipPreview")}</button>
            <button type="button" className="chip py-1" aria-pressed={props.looping} onClick={() => props.setLooping(!props.looping)}>
              {props.looping ? <><Icon name="repeat" /> {t("play.watch.loopOn")}</> : t("play.watch.loop")}
            </button>
          </>
        )}
      </div>
      {problem && <p className="text-meta text-danger" role="alert">{problem}</p>}
      {range && !savedNow && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setMessage(null);
            start(async () => {
              const name = title.trim() || defaultTitle();
              const res = await encodeClip(sliceWatch(watch, range[0], range[1])).then((code) => saveReplayClip(code, name)).catch(() => ({ id: undefined, error: undefined })); // offline
              if (res.error || !res.id) setMessage(res.error ?? t("play.clip.saveFailed"));
              else setSaved({ id: res.id, title: name.slice(0, 80), key });
            });
          }}
        >
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-meta font-semibold">{t("play.watch.clipName")}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={t("play.watch.clipNameHint")} className="field" />
          </label>
          {signedIn && (
            <button type="submit" disabled={pending} className="btn btn-md btn-primary">
              {pending ? t("play.watch.clipSaving") : t("play.watch.clipSave")}
            </button>
          )}
        </form>
      )}
      {range && !signedIn && <p className="text-meta text-muted">{t("play.watch.clipSignIn")}</p>}
      {message && <p className="text-meta text-danger" role="alert">{message}</p>}
      {savedNow && (
        <div className="flex flex-col gap-2 rounded-md bg-white/5 p-2">
          <p className="text-sm font-semibold text-success" role="status">
            <Icon name="check" /> {t("play.watch.clipSaved")} <Link href={`/clips/${savedNow.id}`} className="text-brand underline">{t("play.watch.clipOpen")}</Link>
          </p>
          <PostClipForm id={savedNow.id} title={savedNow.title} />
        </div>
      )}
      {range && canRecord && (
        <div className="flex flex-wrap items-center gap-2">
          {recording === null ? (
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={!props.ready}
              onClick={async () => {
                setMessage(null);
                setRecording(0);
                stop.current = new AbortController();
                try {
                  const { blob, ext } = await recordVideo(watch, props.figures, props.opts, range[0], range[1], setRecording, stop.current.signal);
                  downloadFile(blob, videoName(title.trim() || defaultTitle(), ext));
                } catch (e) {
                  if ((e as Error).message !== "stopped") setMessage(t("play.clip.videoFailed"));
                } finally {
                  setRecording(null);
                  stop.current = null;
                }
              }}
            >
              <Icon name="download" /> {t("play.clip.video")}
            </button>
          ) : (
            <>
              <span className="text-meta" role="status">{t("play.clip.recording", { n: Math.round(recording * 100) })}</span>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => stop.current?.abort()}>{t("common.cancel")}</button>
            </>
          )}
        </div>
      )}
      {signedIn && (
        <Link href="/replays/clips" className="self-start text-meta font-semibold text-brand">{t("play.watch.myClips")} <Icon name="arrowRight" /></Link>
      )}
    </section>
  );
}
