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

// How much of this pixel is heart (classic heart curve, supersampled 4x4 for smooth edges), with a keyhole cut out
// of the middle: a small circle on top of a slot that widens toward the bottom.
function heartCoverage(px, py, w, h, scale) {
  let hit = 0;
  for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
    const x = (((px + (sx + 0.5) / 4) / h) - w / h / 2) * scale;
    const y = -(((py + (sy + 0.5) / 4) / h) - 0.47) * scale;
    const inHeart = Math.pow(x * x + y * y - 1, 3) - x * x * Math.pow(y, 3) <= 0;
    const inKey = x * x + (y - 0.36) * (y - 0.36) <= 0.19 * 0.19 || (y <= 0.36 && y >= -0.36 && Math.abs(x) <= 0.055 + 0.11 * ((0.36 - y) / 0.72));
    if (inHeart && !inKey) hit++;
  }
  return hit / 16;
}

// rgba: transparent background (for the tab icon). Otherwise a solid cream background.
function png(w, h, scale, rgba = false) {
  const bpp = rgba ? 4 : 3;
  const stride = w * bpp + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < w; x++) {
      const a = heartCoverage(x, y, w, h, scale);
      const o = y * stride + 1 + x * bpp;
      if (rgba) { raw[o] = FG[0]; raw[o + 1] = FG[1]; raw[o + 2] = FG[2]; raw[o + 3] = Math.round(255 * a); }
      else for (let c = 0; c < 3; c++) raw[o + c] = Math.round(BG[c] * (1 - a) + FG[c] * a);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = rgba ? 6 : 2;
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

// The browser tab icon: a PNG wrapped in an .ico file.
const tab = png(64, 64, 3.0, true);
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
head[6] = 64; head[7] = 64; head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12);
head.writeUInt32LE(tab.length, 14); head.writeUInt32LE(22, 18);
fs.writeFileSync(new URL("../app/favicon.ico", import.meta.url), Buffer.concat([head, tab]));
console.log("wrote favicon.ico");
