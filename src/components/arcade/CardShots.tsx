"use client";
// The trainers' link-preview pictures (round 1106, Matthew: "make the cards the embedded image when you link their
// urls somewhere like discord"). A site like Discord shows one still picture for a link, so each trainer's card is
// drawn here large, on one held frame, with its title over it, and saved as a file by tools/arcade-cards (which opens
// this page on a dev server and asks for each picture). The page only exists on a dev server (app/arcade/card-shots).
// The pictures are made from the game's art like the cards themselves, so they live in public/outlines/melee/cards/
// with the rest of it, out of the public copy.
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n/client";
import { alwaysFighterDetail } from "@/lib/outlines";
import type { MessageKey } from "@/lib/i18n/base";
import { ART, GAME_LOOK, GAUNTLET_LOOK, QUIZ_LOOK } from "./ArcadeArt";
import DiArt from "./DiArt";
import KillArt from "./KillArt";
import TechChaseArt from "./TechChaseArt";

const W = 1200;
const H = 630;
const INK = "#12102e";
/** The pictures are drawn at this many pixels a card unit (a card is 110 units tall), then fitted to 1200 x 630. */
const RATIO = 6;

// `above`: a picture with no sky of its own (the tech chase's was, until round 1171 put it on Final Destination) is fitted above the title's band
// instead of filling the whole picture.
type Shot = { key: string; title: MessageKey; line: MessageKey; color: string; art: React.ReactNode; above?: boolean };
/**
 * Each picture: the card's look, and the frame of its loop that's held (chosen by eye: DI survival in the freeze, the
 * tipper landed and the stick tilting; Does it kill? as the launch starts; the tech chase mid-roll).
 */
const SHOTS: Shot[] = [
  { key: "di", ...GAME_LOOK.di, art: <DiArt fallback={null} ratio={RATIO} still={63} /> },
  { key: "kill", ...QUIZ_LOOK.kill, art: <KillArt fallback={null} ratio={RATIO} still={54} /> },
  { key: "tech-chase", ...GAME_LOOK.tech, art: <TechChaseArt fallback={null} ratio={RATIO} still={70} /> }, // on Final Destination since round 1171, so it covers the picture
  // The replay player's own picture: Falco spiking Fox, painted from the disc by tools/melee-disc/build-replay-card.mjs.
  // eslint-disable-next-line @next/next/no-img-element -- drawn onto a canvas here, not shown as a page picture
  { key: "replay", title: "play.watch.title", line: "play.watch.subtitle", color: "#ff7ab6", art: <img src="/outlines/melee/cards/replay.webp" alt="" /> },
  // Round 1170: the cards of the games that show the game, painted from the disc by tools/melee-disc/build-arcade-cards.mjs.
  ...([
    ["major", { title: "history.arcade.major.title", line: "history.arcade.major.line", color: "#ffd447" }],
    ["punish", GAME_LOOK.punish],
    ["exchange", GAME_LOOK.exchange],
    ["name", GAME_LOOK.name],
    ["react", GAME_LOOK.react],
    ["l-cancel", GAME_LOOK.lcancel],
    ["short-hop", GAME_LOOK.shorthop],
    ["parry", GAME_LOOK.parry],
    ["tech", GAME_LOOK.utech],
    ["tech-read", GAME_LOOK.techread],
    ["ledge", GAME_LOOK.ledge],
    ["getup", GAME_LOOK.getup],
    ["dodge", GAME_LOOK.dodge],
    ["stage", GAME_LOOK.stage],
    ["powershield", GAME_LOOK.powershield],
    ["wobble", GAME_LOOK.wobble],
  ] as const).map(([key, look]): Shot => ({
    key,
    title: look.title,
    line: look.line,
    color: look.color,
    // eslint-disable-next-line @next/next/no-img-element -- drawn onto a canvas here, not shown as a page picture
    art: <img src={`/outlines/melee/cards/${key}.webp`} alt="" />,
  })),
  // round 1366: the games drawn in plain shapes had no picture of their own (a link showed the site's). Their shapes
  // are fitted above the title, on the card's color.
  { key: "frames", ...QUIZ_LOOK.frames, above: true },
  { key: "move", ...QUIZ_LOOK.move, above: true },
  { key: "shield", ...QUIZ_LOOK.shield, above: true },
  { key: "higher-lower", ...GAME_LOOK.hl, above: true },
  { key: "sets", ...GAME_LOOK.sets },
  { key: "player", title: "history.arcade.player.title", line: "history.arcade.player.line", color: "#ff6b5e", art: ART.player, above: true },
  { key: "gauntlet", ...GAUNTLET_LOOK, art: ART.gauntlet, above: true },
  // The Arcade itself: six of the painted cards side by side (put together in __cardShot).
  { key: "arcade", title: "history.arcade.title", line: "history.arcade.card.tag", color: "#ffd447", art: null },
];
const MOSAIC = ["punish", "stage", "exchange", "react", "name", "replay"];

/** A plain card's shapes (an SVG on the page) as a picture a canvas can draw. */
async function svgPicture(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", "1200");
  copy.setAttribute("height", "660");
  copy.setAttribute("font-family", "Arial, sans-serif");
  return loadPicture(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`);
}
function loadPicture(src: string): Promise<HTMLImageElement> {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error(`Couldn't load ${src.slice(0, 60)}`));
    img.src = src;
  });
}
/** The Arcade's own picture: six painted cards, three across and two down. */
async function mosaic(): Promise<HTMLCanvasElement> {
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const ctx = out.getContext("2d")!;
  const pictures = await Promise.all(MOSAIC.map((k) => loadPicture(`/outlines/melee/cards/${k}.webp`)));
  const cw = W / 3;
  const ch = H / 2;
  pictures.forEach((p, i) => {
    const x = (i % 3) * cw;
    const y = Math.floor(i / 3) * ch;
    const k = Math.max(cw / p.naturalWidth, ch / p.naturalHeight);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cw, ch);
    ctx.clip();
    ctx.drawImage(p, x + (cw - p.naturalWidth * k) / 2, y + (ch - p.naturalHeight * k) / 2, p.naturalWidth * k, p.naturalHeight * k);
    ctx.restore();
  });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  for (const x of [cw, cw * 2]) ctx.strokeRect(x, -10, 0, H + 20);
  ctx.strokeRect(-10, ch, W + 20, 0);
  return out;
}

/** A picture, 1200 x 630: the card's art filling it, its title and line over a dark band at the bottom. */
function compose(art: HTMLCanvasElement | HTMLImageElement, title: string, line: string, color: string, font: string, above = false): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const ctx = out.getContext("2d")!;
  // The card's colour behind (a picture with no sky of its own, the tech chase, shows it), with its dots.
  const tile = ctx.createLinearGradient(0, 0, W * 0.4, H);
  tile.addColorStop(0, color);
  tile.addColorStop(1, INK);
  ctx.fillStyle = tile;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(18,16,46,0.18)";
  for (let y = 6; y < H; y += 14) for (let x = 6 + ((y / 14) % 2) * 7; x < W; x += 14) ctx.fillRect(x, y, 3, 3);
  // The art, covering the picture (a narrower one is centred).
  const aw = art instanceof HTMLImageElement ? art.naturalWidth : art.width;
  const ah = art instanceof HTMLImageElement ? art.naturalHeight : art.height;
  ctx.imageSmoothingQuality = "high";
  if (above) {
    const k = (H * 0.66) / ah;
    ctx.drawImage(art, (W - aw * k) / 2 + 60, 40, aw * k, ah * k);
  } else {
    const k = Math.max(H / ah, W / aw);
    ctx.drawImage(art, (W - aw * k) / 2, (H - ah * k) / 2, aw * k, ah * k);
  }
  // The band, the title and the line.
  const band = ctx.createLinearGradient(0, H * 0.5, 0, H);
  band.addColorStop(0, "rgba(10,8,32,0)");
  band.addColorStop(0.55, "rgba(10,8,32,0.82)");
  band.addColorStop(1, "rgba(10,8,32,0.96)");
  ctx.fillStyle = band;
  ctx.fillRect(0, H * 0.5, W, H * 0.5);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(56, 470);
  ctx.lineTo(196, 470);
  ctx.lineTo(190, 480);
  ctx.lineTo(50, 480);
  ctx.closePath();
  ctx.fill();
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.font = `italic 900 76px ${font}`;
  ctx.fillText(title.toUpperCase(), 52, 556, W - 104);
  ctx.fillStyle = "#d8dcff";
  ctx.font = `600 30px ${font}`;
  ctx.fillText(line, 54, 600, W - 108);
  // Whose it is, top right (DI survival's stick is top left).
  ctx.font = `italic 900 26px ${font}`;
  const tag = "SMASHY.GG · ARCADE";
  const tw = ctx.measureText(tag).width;
  // A plain card's shapes reach the top right corner (Guess the move's question mark), so its tag sits top left.
  const tx = above ? 40 : W - 40 - (tw + 36);
  ctx.fillStyle = "rgba(10,8,32,0.78)";
  ctx.fillRect(tx, 34, tw + 36, 46);
  ctx.fillStyle = color;
  ctx.fillRect(tx, 34, 6, 46);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(tag, tx + 20, 67);
  return out;
}

declare global {
  interface Window {
    /** tools/arcade-cards: the named picture as a PNG, sent to `to` (the tool's own address on this computer). */
    __cardShot?: (key: string, to: string) => Promise<string>;
  }
}

export default function CardShots() {
  // The link previews show the painted fighters whatever this browser's setting (round 1154).
  useEffect(() => {
    alwaysFighterDetail(true);
    return () => alwaysFighterDetail(false);
  }, []);
  const t = useT();
  const boxes = useRef<Record<string, HTMLDivElement | null>>({});
  useEffect(() => {
    window.__cardShot = async (key, to) => {
      const shot = SHOTS.find((s) => s.key === key);
      const box = boxes.current[key];
      const svg = box?.querySelector<SVGSVGElement>(":scope > svg");
      const art = shot?.key === "arcade" ? await mosaic() : svg ? await svgPicture(svg) : box?.querySelector<HTMLCanvasElement | HTMLImageElement>("canvas, img");
      if (!shot || !art) throw new Error(`No picture for ${key} yet.`);
      const font = getComputedStyle(document.body).fontFamily;
      const blob = await new Promise<Blob | null>((done) => compose(art, t(shot.title), t(shot.line), shot.color, font, shot.above).toBlob(done, "image/png"));
      if (!blob) throw new Error("The picture couldn't be made.");
      const res = await fetch(`${to}?name=${encodeURIComponent(key)}`, { method: "POST", body: blob });
      return `${key}: ${res.status}`;
    };
    return () => {
      delete window.__cardShot;
    };
  }, [t]);
  return (
    <div className="flex flex-col gap-6 p-4">
      <p className="text-sm text-muted">The trainers&apos; link-preview pictures, for tools/arcade-cards. Each is drawn below at {RATIO} pixels a card unit.</p>
      {SHOTS.map((s) => (
        <div key={s.key} data-shot={s.key} ref={(el) => void (boxes.current[s.key] = el)} className="grid [&>canvas]:h-full [&>canvas]:w-auto [&>img]:h-full" style={{ width: (110 * RATIO * W) / H, height: 110 * RATIO, gridTemplateRows: "100%", background: s.color }}>
          {s.art}
        </div>
      ))}
    </div>
  );
}
