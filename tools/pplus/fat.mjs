// Read-only access to a Project+ SD card image (the sd.raw inside Project+'s Dolphin download): a small FAT32
// reader (round 1191). No partition table; long file names; nothing is ever written.
import fs from "node:fs";

export function openCard(path) {
  const fd = fs.openSync(path, "r");
  const rd = (off, len) => { const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, off); return b; };
  const bs = rd(0, 512);
  const bps = bs.readUInt16LE(11), spc = bs[13], reserved = bs.readUInt16LE(14), nfats = bs[16];
  const fatSize = bs.readUInt32LE(36), root = bs.readUInt32LE(44);
  const fatOff = reserved * bps, dataOff = (reserved + nfats * fatSize) * bps, csize = bps * spc;
  const fat = rd(fatOff, fatSize * bps);
  const chain = (c) => { const out = []; while (c >= 2 && c < 0x0ffffff8) { out.push(c); c = fat.readUInt32LE(c * 4) & 0x0fffffff; } return out; };
  const readChain = (c, size) => {
    const cs = chain(c); const buf = Buffer.concat(cs.map((x) => rd(dataOff + (x - 2) * csize, csize)));
    return size === undefined ? buf : buf.subarray(0, size);
  };
  const list = (cluster) => {
    const d = readChain(cluster); const out = []; let lfn = [];
    for (let i = 0; i + 32 <= d.length; i += 32) {
      const e = d.subarray(i, i + 32);
      if (e[0] === 0) break;
      if (e[0] === 0xe5) { lfn = []; continue; }
      if (e[11] === 0x0f) {
        let s = "";
        for (const o of [1, 3, 5, 7, 9, 14, 16, 18, 20, 22, 24, 28, 30]) { const ch = e.readUInt16LE(o); if (ch === 0 || ch === 0xffff) break; s += String.fromCharCode(ch); }
        lfn.unshift(s); continue;
      }
      if (e[11] & 0x08) { lfn = []; continue; }
      let name = lfn.join("");
      if (!name) {
        const base = e.subarray(0, 8).toString("latin1").trimEnd(), ext = e.subarray(8, 11).toString("latin1").trimEnd();
        name = ext ? base + "." + ext : base;
      }
      lfn = [];
      if (name === "." || name === "..") continue;
      out.push({ name, dir: !!(e[11] & 0x10), size: e.readUInt32LE(28), cluster: (e.readUInt16LE(20) << 16) | e.readUInt16LE(26) });
    }
    return out;
  };
  const find = (p) => {
    let cur = { dir: true, cluster: root, name: "" };
    for (const part of p.split("/").filter(Boolean)) {
      const n = list(cur.cluster).find((x) => x.name.toLowerCase() === part.toLowerCase());
      if (!n) return null; cur = n;
    }
    return cur;
  };
  return {
    ls: (p) => { const n = find(p); return n && n.dir ? list(n.cluster) : null; },
    read: (p) => { const n = find(p); return n && !n.dir ? readChain(n.cluster, n.size) : null; },
  };
}
