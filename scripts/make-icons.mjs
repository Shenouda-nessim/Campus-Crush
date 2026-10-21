// Generates the app icons and the link-preview image (a wine-red heart on cream) into /public.
// Run: node scripts/make-icons.mjs
import fs from "node:fs";
import zlib from "node:zlib";

const BG = [0xf5, 0xf1, 0xef], FG = [0xbe, 0x12, 0x3c];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

// How much of this pixel is inside the heart (classic heart curve, supersampled 4x4 for smooth edges).
function heartCoverage(px, py, w, h, scale) {
  let hit = 0;
  for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
    const x = (((px + (sx + 0.5) / 4) / h) - w / h / 2) * scale;
    const y = -(((py + (sy + 0.5) / 4) / h) - 0.47) * scale;
    if (Math.pow(x * x + y * y - 1, 3) - x * x * Math.pow(y, 3) <= 0) hit++;
  }
  return hit / 16;
}

function png(w, h, scale) {
  const stride = w * 3 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < w; x++) {
      const a = heartCoverage(x, y, w, h, scale);
      for (let i = 0; i < 3; i++) raw[y * stride + 1 + x * 3 + i] = Math.round(BG[i] * (1 - a) + FG[i] * a);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

for (const [name, w, h, scale] of [
  ["icon-192.png", 192, 192, 3.0],
  ["icon-512.png", 512, 512, 3.0],
  ["apple-touch-icon.png", 180, 180, 3.0],
  ["og.png", 1200, 630, 3.4], // link preview
]) {
  fs.writeFileSync(new URL(`../public/${name}`, import.meta.url), png(w, h, scale));
  console.log("wrote", name);
}
