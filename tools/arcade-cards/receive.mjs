// Saves the Arcade trainers' link-preview pictures (round 1106). Discord and other sites show one still picture for a
// link; each trainer's is its card, drawn large on one held frame with its title (src/components/arcade/CardShots.tsx,
// at /arcade/card-shots on a dev server). A browser draws them, so this small server on this computer takes each
// picture from that page and writes it to public/outlines/melee/cards/ (made from the game's art, so kept out of the
// public copy with the rest of public/outlines).
//
// To make them again after the trainers' look changes:
//   1. npm run dev                                  (the site on http://localhost:3000)
//   2. node tools/arcade-cards/receive.mjs          (this, on http://localhost:3978; it stops after twenty minutes)
//   3. The replay player's own picture (replay.webp, which the "replay" card and preview are made from) is painted from
//      the disc since round 1135: npx tsx tools/melee-disc/build-replay-card.mjs "<disc image>". (Before that it was a
//      frame of a real replay, saved like this: open http://localhost:3000/replays/watch, load a replay, pause on a
//      good frame, and in the browser's console run, the bottom quarter with the players' names left off:)
//        { const c = document.querySelector("canvas"), o = document.createElement("canvas"); o.width = c.width; o.height = Math.round(c.height * 0.74);
//          o.getContext("2d").drawImage(c, 0, 0); o.toBlob((b) => fetch("http://localhost:3978/art?name=replay", { method: "POST", body: b })); }
//   4. open http://localhost:3000/arcade/card-shots, wait for the pictures to show, and in the console run
//        for (const k of ["di", "kill", "tech-chase", "replay", "major", "punish", "exchange", "name", "react", "stage", "frames", "move", "shield", "higher-lower", "sets", "player", "gauntlet", "arcade"]) console.log(await __cardShot(k, "http://localhost:3978/card"))
//      (the painted games' cards: npx tsx tools/melee-disc/build-arcade-cards.mjs "<disc image>" first)
//
// Only this computer can reach it (127.0.0.1), it only answers pages opened from localhost, and it only writes the
// names below.
import fs from "node:fs";
import http from "node:http";
import sharp from "sharp";

// The games whose cards are painted from the disc (round 1170, tools/melee-disc/build-arcade-cards.mjs, which makes
// their <name>.webp first).
const PAINTED = ["major", "punish", "exchange", "name", "react", "stage", "l-cancel", "short-hop", "parry", "tech", "tech-read", "ledge", "getup", "dodge", "powershield", "wobble"];

const OUT = "public/outlines/melee/cards";
// round 1366: the games drawn in plain shapes, and the Arcade itself (six painted cards side by side).
const PLAIN = ["frames", "move", "shield", "higher-lower", "sets", "player", "gauntlet", "arcade"];
const CARDS = new Set(["di", "kill", "tech-chase", "replay", ...PAINTED, ...PLAIN]);
const ART = new Set(["replay"]);
const PORT = 3978;
fs.mkdirSync(OUT, { recursive: true });

http
  .createServer(async (req, res) => {
    // A page on the dev site is at another address (another port), so the browser asks first whether it may send here.
    const origin = req.headers.origin ?? "";
    if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const url = new URL(req.url ?? "/", "http://localhost");
    const name = url.searchParams.get("name") ?? "";
    const kind = url.pathname === "/card" ? "card" : url.pathname === "/art" ? "art" : null;
    if (req.method !== "POST" || !kind || !(kind === "card" ? CARDS : ART).has(name)) return res.writeHead(400).end("unknown picture");
    const parts = [];
    for await (const c of req) parts.push(c);
    const body = Buffer.concat(parts);
    try {
      if (kind === "card") {
        // The preview picture: 1200 x 630, as a JPEG (Discord and the rest take it; a PNG of a painted scene is far bigger).
        await sharp(body).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 86, mozjpeg: true }).toFile(`${OUT}/${name}.jpg`);
        console.log("saved", `${OUT}/${name}.jpg`, fs.statSync(`${OUT}/${name}.jpg`).size, "bytes");
      } else {
        // A card's own picture: twice the card's size at its biggest, as WebP.
        await sharp(body).resize({ width: 800, withoutEnlargement: true }).webp({ quality: 82 }).toFile(`${OUT}/${name}.webp`);
        console.log("saved", `${OUT}/${name}.webp`, fs.statSync(`${OUT}/${name}.webp`).size, "bytes");
      }
      res.writeHead(200).end("saved");
    } catch (e) {
      console.error(e);
      res.writeHead(500).end("couldn't save it");
    }
  })
  .listen(PORT, "127.0.0.1", () => console.log(`Waiting for pictures on http://localhost:${PORT} (stops in twenty minutes).`));
setTimeout(() => process.exit(0), 20 * 60 * 1000);
