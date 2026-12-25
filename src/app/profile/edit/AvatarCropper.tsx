"use client";

import Icon from "@/components/ui/Icon";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { onlyWhenClosed, useModalDialog } from "@/lib/useModalDialog";

const MAX_VIEW = 288; // the crop box, in CSS pixels (smaller when the window can't hold it)
const OUT = 512; // the saved picture, in pixels
const MAX_ZOOM = 4;

type Pos = { x: number; y: number }; // where the image's top-left corner sits inside the crop box

/**
 * Crop a profile picture: drag to move; two fingers, the slider, scroll wheel or +/- buttons to zoom.
 * Hands back a square JPEG of what's inside the square.
 */
export default function AvatarCropper({ src, onCancel, onDone }: { src: string; onCancel: () => void; onDone: (picture: Blob) => void }) {
  const t = useT();
  // A 320px phone (or large text) leaves less than 288px inside the window: the box used to stick out of it (round 1625).
  // 4.5rem is the window's own margin and padding (its classes below); this only ever runs in the browser, after a tap.
  const [VIEW] = useState(() => Math.max(160, Math.min(MAX_VIEW, Math.floor(document.documentElement.clientWidth - 4.5 * parseFloat(getComputedStyle(document.documentElement).fontSize) - 2))));
  const dialog = useModalDialog();
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  // The fingers (or mouse) on the picture, and where everything was when the last one landed or lifted.
  const fingers = useRef(new Map<number, Pos>());
  const grip = useRef<{ mid: Pos; apart: number; pos: Pos; zoom: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // The picture being cropped: the original, or a rotated copy (a temporary blob: link).
  const [working, setWorking] = useState(src);

  useEffect(() => {
    const el = new Image();
    el.crossOrigin = "anonymous"; // so a picture from storage can be redrawn and saved
    el.onload = () => {
      const s = VIEW / Math.min(el.naturalWidth, el.naturalHeight);
      setPos({ x: (VIEW - el.naturalWidth * s) / 2, y: (VIEW - el.naturalHeight * s) / 2 });
      setZoom(1);
      setImg(el);
    };
    el.onerror = () => setFailed(true);
    el.src = working;
    return () => {
      if (working !== src && working.startsWith("blob:")) URL.revokeObjectURL(working);
    };
  }, [working, src, VIEW]);

  // Turn the picture a quarter turn clockwise (makes a rotated copy, then crops that).
  const rotate = () => {
    if (!img) return;
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalHeight;
    canvas.height = img.naturalWidth;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, 0, 0);
    try {
      canvas.toBlob((b) => b && setWorking(URL.createObjectURL(b)), "image/png");
    } catch {
      setFailed(true);
    }
  };

  const scaleFor = (z: number) => (img ? (VIEW / Math.min(img.naturalWidth, img.naturalHeight)) * z : 1);
  // Keep the picture covering the whole crop box.
  const clamp = (p: Pos, z: number): Pos => {
    if (!img) return p;
    const s = scaleFor(z);
    return {
      x: Math.min(0, Math.max(VIEW - img.naturalWidth * s, p.x)),
      y: Math.min(0, Math.max(VIEW - img.naturalHeight * s, p.y)),
    };
  };
  /** The middle of the fingers inside the box, and how far apart two of them are. */
  const measure = () => {
    const r = box.current!.getBoundingClientRect();
    const [a, b = a] = [...fingers.current.values()];
    return { mid: { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }, apart: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const regrip = () => {
    grip.current = fingers.current.size ? { ...measure(), pos, zoom } : null;
  };
  const lift = (id: number) => {
    if (fingers.current.delete(id)) regrip();
  };
  // Zoom around the middle of the square.
  const zoomTo = (next: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const ratio = scaleFor(z) / scaleFor(zoom);
    const c = VIEW / 2;
    setPos(clamp({ x: c - (c - pos.x) * ratio, y: c - (c - pos.y) * ratio }, z));
    setZoom(z);
  };

  // Scroll-wheel zoom. A native listener, because React's can't stop the page behind from scrolling.
  const latest = useRef({ zoomTo, zoom });
  useEffect(() => {
    latest.current = { zoomTo, zoom };
  });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      latest.current.zoomTo(latest.current.zoom - e.deltaY * 0.002);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [img]);

  const save = () => {
    if (!img) return;
    const s = scaleFor(zoom);
    const canvas = document.createElement("canvas");
    canvas.width = OUT;
    canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return setFailed(true);
    ctx.fillStyle = "#ffffff"; // see-through parts become white
    ctx.fillRect(0, 0, OUT, OUT);
    ctx.drawImage(img, -pos.x / s, -pos.y / s, VIEW / s, VIEW / s, 0, 0, OUT, OUT);
    try {
      canvas.toBlob((b) => (b ? onDone(b) : setFailed(true)), "image/jpeg", 0.9);
    } catch {
      setFailed(true);
    }
  };

  const s = scaleFor(zoom);
  return (
    <dialog
      ref={dialog}
      onClose={onlyWhenClosed(onCancel)}
      aria-label={t("people.crop.title")}
      className="m-auto w-[22rem] max-w-[calc(100vw-2rem)] card-cut p-5 text-foreground"
    >
      <h2 className="mb-1 text-lg font-bold">{t("people.crop.title")}</h2>
      <p className="mb-3 text-meta text-muted">{t("people.crop.help")}</p>
      {failed ? (
        <p role="alert" className="text-sm text-danger">{t("people.crop.failed")}</p>
      ) : (
        <div
          className="relative mx-auto touch-none select-none overflow-hidden rounded-xl bg-surface-2"
          style={{ width: VIEW, height: VIEW, cursor: img ? "grab" : "default" }}
          onPointerDown={(e) => {
            if (!img || fingers.current.size >= 2) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            regrip();
          }}
          onPointerMove={(e) => {
            const g = grip.current;
            if (!g || !fingers.current.has(e.pointerId)) return;
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const now = measure();
            // One finger moves the picture; two also zoom it, around the spot between them.
            const z = g.apart > 0 ? Math.min(MAX_ZOOM, Math.max(1, (g.zoom * now.apart) / g.apart)) : g.zoom;
            const ratio = z / g.zoom;
            setZoom(z);
            setPos(clamp({ x: now.mid.x - (g.mid.x - g.pos.x) * ratio, y: now.mid.y - (g.mid.y - g.pos.y) * ratio }, z));
          }}
          onPointerUp={(e) => lift(e.pointerId)}
          onPointerCancel={(e) => lift(e.pointerId)}
          ref={box}
          tabIndex={0}
          role="group"
          aria-roledescription={t("people.crop.area")}
          aria-label={t("people.crop.areaHelp")}
          onKeyDown={(e) => {
            if (e.key === "+" || e.key === "=") return zoomTo(zoom + 0.25);
            if (e.key === "-") return zoomTo(zoom - 0.25);
            const step = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
            if (!step) return;
            e.preventDefault();
            setPos(clamp({ x: pos.x + step[0], y: pos.y + step[1] }, zoom));
          }}
        >
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={working}
              alt=""
              draggable={false}
              className="pointer-events-none absolute left-0 top-0 max-w-none"
              style={{ width: img.naturalWidth * s, height: img.naturalHeight * s, transform: `translate(${pos.x}px, ${pos.y}px)` }}
            />
          )}
          {/* The square that becomes the picture; outside it is dimmed. */}
          <div className="pointer-events-none absolute inset-0 rounded-[4px]" style={{ boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.5)" }} />
        </div>
      )}
      <div className="mt-4 flex items-center gap-3">
        <button type="button" onClick={() => zoomTo(zoom - 0.25)} disabled={!img || zoom <= 1} className="btn btn-sm btn-ghost" aria-label={t("people.crop.zoomOut")}><Icon name="minus" /></button>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          disabled={!img}
          onChange={(e) => zoomTo(Number(e.target.value))}
          aria-label={t("people.crop.zoom")}
          className="min-w-0 flex-1"
        />
        <button type="button" onClick={() => zoomTo(zoom + 0.25)} disabled={!img || zoom >= MAX_ZOOM} className="btn btn-sm btn-ghost" aria-label={t("people.crop.zoomIn")}><Icon name="plus" /></button>
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={rotate} disabled={!img || failed} className="btn btn-sm btn-ghost mr-auto" aria-label={t("people.crop.rotateAria")}><Icon name="refresh" /> {t("people.crop.rotate")}</button>
        <button type="button" onClick={() => dialog.current?.close()} className="btn btn-sm btn-ghost">{t("common.cancel")}</button>
        <button type="button" onClick={save} disabled={!img || failed} className="btn btn-sm btn-primary">{t("people.crop.save")}</button>
      </div>
    </dialog>
  );
}
