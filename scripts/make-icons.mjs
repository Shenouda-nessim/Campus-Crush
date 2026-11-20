// Generates the app icons and the link-preview image (the wax seal on paper) into /public and app/favicon.ico.
// Run: node scripts/make-icons.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const PAPER = "#f3f1ec", WAX = "#a8142e", INK = "#16141c";
const WAXPATH = "M50 3c6 0 8 5 13 6s10-2 14 2 1 9 4 14 8 5 9 11-4 9-4 14 3 9-1 14-9 3-13 7-3 10-9 11-9-3-14-3-8 4-14 3-7-7-11-11-10-2-13-7 1-9 0-14-5-8-4-14 8-6 10-11-1-9 3-14 10-2 14-3 7-6 11-6z";
const sealBody = `
  <path fill="${WAX}" d="${WAXPATH}"/>
  <circle cx="50" cy="50" r="33" fill="none" stroke="${PAPER}" stroke-opacity=".28" stroke-width="1.4"/>
  <path fill="${PAPER}" d="M50 72s-18-11-23-22c-3.5-8 .8-16 8.6-16 4.8 0 8.2 2.6 10 5.8h8.8c1.8-3.2 5.2-5.8 10-5.8 7.8 0 12.1 8 8.6 16-5 11-23 22-23 22z"/>
  <circle cx="50" cy="49" r="3.6" fill="${WAX}"/>
  <path fill="${WAX}" d="M47.8 51h4.4l1.7 9h-7.8z"/>`;

// A square icon: the seal centred on paper (or transparent for the tab icon).
const square = (size, scale, bg) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${bg ? `<rect width="${size}" height="${size}" fill="${PAPER}"/>` : ""}
  <g transform="translate(${(size - 100 * scale) / 2} ${(size - 100 * scale) / 2}) scale(${scale})">${sealBody}</g></svg>`;

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${PAPER}"/>
  <g transform="translate(150 175) scale(2.8)">${sealBody}</g>
  <text x="520" y="285" font-family="Georgia, 'Times New Roman', serif" font-size="84" fill="${INK}">Campus Crush</text>
  <text x="524" y="360" font-family="Georgia, 'Times New Roman', serif" font-size="40" fill="${INK}">It only opens if it’s mutual.</text>
  <text x="524" y="425" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="#6a6672">Secretly pick someone at your school.</text>
</svg>`;

const out = (n) => fileURLToPath(new URL(`../public/${n}`, import.meta.url));
for (const [name, size, scale] of [["icon-192.png", 192, 1.5], ["icon-512.png", 512, 4], ["apple-touch-icon.png", 180, 1.4]]) {
  await sharp(Buffer.from(square(size, scale, true))).png().toFile(out(name));
  console.log("wrote", name);
}
await sharp(Buffer.from(og)).png().toFile(out("og.png"));
console.log("wrote og.png");

// The browser tab icon: a PNG wrapped in an .ico file.
const tab = await sharp(Buffer.from(square(64, 0.62, false))).png().toBuffer();
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
head[6] = 64; head[7] = 64; head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12);
head.writeUInt32LE(tab.length, 14); head.writeUInt32LE(22, 18);
fs.writeFileSync(new URL("../app/favicon.ico", import.meta.url), Buffer.concat([head, tab]));
console.log("wrote favicon.ico");
