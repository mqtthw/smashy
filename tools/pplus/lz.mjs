// Nintendo's LZ77 packing as the stage files use it: type 0x10, and the extended type 0x11.
export function unpack(src) {
  const type = src[0];
  if (type !== 0x10 && type !== 0x11) return src;
  let size = src[1] | (src[2] << 8) | (src[3] << 16), p = 4;
  if (size === 0) { size = src.readUInt32LE(4); p = 8; }
  const out = Buffer.alloc(size); let o = 0;
  while (o < size) {
    const flags = src[p++];
    for (let bit = 7; bit >= 0 && o < size; bit--) {
      if (!((flags >> bit) & 1)) { out[o++] = src[p++]; continue; }
      let len, disp;
      if (type === 0x10) { len = (src[p] >> 4) + 3; disp = (((src[p] & 15) << 8) | src[p + 1]) + 1; p += 2; }
      else {
        const ind = src[p] >> 4;
        if (ind === 0) { len = (((src[p] & 15) << 4) | (src[p + 1] >> 4)) + 0x11; disp = (((src[p + 1] & 15) << 8) | src[p + 2]) + 1; p += 3; }
        else if (ind === 1) { len = (((src[p] & 15) << 12) | (src[p + 1] << 4) | (src[p + 2] >> 4)) + 0x111; disp = (((src[p + 2] & 15) << 8) | src[p + 3]) + 1; p += 4; }
        else { len = ind + 1; disp = (((src[p] & 15) << 8) | src[p + 1]) + 1; p += 2; }
      }
      for (let k = 0; k < len && o < size; k++, o++) out[o] = out[o - disp];
    }
  }
  return out;
}
