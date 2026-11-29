// A clip as a video file, made in the browser (round 1043: "sharing gameplay" outside Smashy, on Discord or X): the
// same picture as the clip player, drawn frame by frame onto a canvas and recorded with the browser's own recorder.
// Nothing is uploaded and nothing runs on Smashy's servers. It records in real time, so a 20-second clip takes 20
// seconds; MP4 where the browser can make it (Safari, recent Chrome), otherwise WebM.
import { drawReplay, type Cam, type DrawOptions } from "./replayDraw";
import type { ReplayFigures } from "./replayFigures";
import type { Watch } from "./replayWatch";

/** The best format this browser can record, or null when it can't record a canvas at all. */
export function videoFormat(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  for (const mime of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext: mime.startsWith("video/mp4") ? "mp4" : "webm" };
  }
  return null;
}

/**
 * Records frames `from` to `to` of `w` at 960×600 (16:10, like the player). `onProgress` gets 0 to 1. Resolves to the
 * file, or rejects when recording fails or `signal` stops it.
 */
export async function recordVideo(
  w: Watch,
  figures: Record<number, ReplayFigures | null>,
  opts: DrawOptions,
  from: number,
  to: number,
  onProgress: (done: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; ext: string }> {
  const format = videoFormat();
  if (!format) throw new Error("no recorder");
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  // Drawn at 640×400 and scaled up, so labels and lines are the size they are on a laptop screen.
  ctx.setTransform(1.5, 0, 0, 1.5, 0, 0);
  const stream = canvas.captureStream(60);
  // Chrome's MP4 recorder makes about 2.2 times the rate asked for on these pictures (measured: 1.2 asked, 2.7 made),
  // so asking 1 Mbit/s gives about 8.5 MB for a 30-second clip: under Discord's 10 MB limit for free accounts.
  const recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: 1_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
  let cam: Cam = null;
  cam = drawReplay(ctx, 640, 400, w, from, figures, cam, { ...opts, hud: true });
  recorder.start(1000);
  const start = performance.now();
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal?.aborted) {
        recorder.stop();
        reject(new Error("stopped"));
        return;
      }
      // The frame that should be showing now, so the video keeps the game's own speed even if drawing lags.
      const f = Math.min(to, from + Math.floor(((performance.now() - start) / 1000) * 60));
      cam = drawReplay(ctx, 640, 400, w, f, figures, cam, { ...opts, hud: true });
      onProgress((f - from) / Math.max(1, to - from));
      if (f >= to) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  return { blob: new Blob(chunks, { type: format.mime.split(";")[0] }), ext: format.ext };
}

/** Saves a file to the viewer's device. */
export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A file name from a clip's title: letters, digits and dashes. */
export const videoName = (title: string, ext: string) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "smashy-clip"}.${ext}`;
