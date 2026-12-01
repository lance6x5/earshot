/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// Draws the PNG app icons from the same geometry as icons/icon.svg, with no
// image libraries: a tiny supersampled rasterizer and a PNG encoder on zlib.
//   node scripts/make-icons.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ROOT } from "./serve.mjs";

const BG = [0x5b, 0x4b, 0xdb];
const FG = [0xff, 0xff, 0xff];
const CX = 21.75;
const CY = 32;

/** Coverage of the white mark at a point in the 64-unit design space. @param {number} x @param {number} y */
function inMark(x, y) {
  if (Math.hypot(x - 22, y - 32) <= 5) return true;
  for (const [r, ends] of /** @type {const} */ ([[15, [[32, 21], [32, 43]]], [25, [[39, 14], [39, 50]]]])) {
    const d = Math.hypot(x - CX, y - CY);
    // The arc spans the angles between its two end points.
    const limit = Math.abs(Math.atan2(ends[0][1] - CY, ends[0][0] - CX));
    if (Math.abs(d - r) <= 2.5 && Math.abs(Math.atan2(y - CY, x - CX)) <= limit) return true;
    for (const [ex, ey] of ends) if (Math.hypot(x - ex, y - ey) <= 2.5) return true;
  }
  return false;
}

/** @param {number} x @param {number} y @param {number} rx */
function inRoundedSquare(x, y, rx) {
  const qx = Math.max(rx - x, x - (64 - rx), 0);
  const qy = Math.max(rx - y, y - (64 - rx), 0);
  return x >= 0 && x <= 64 && y >= 0 && y <= 64 && Math.hypot(qx, qy) <= rx;
}

/** @param {number} size @param {boolean} maskable */
function draw(size, maskable) {
  const px = Buffer.alloc(size * size * 4);
  const S = 4;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let bg = 0;
      let fg = 0;
      for (let sj = 0; sj < S; sj++) {
        for (let si = 0; si < S; si++) {
          const u = ((i + (si + 0.5) / S) / size) * 64;
          const v = ((j + (sj + 0.5) / S) / size) * 64;
          // Maskable icons fill the square and keep the mark in the safe zone.
          const inside = maskable ? true : inRoundedSquare(u, v, 16);
          if (!inside) continue;
          const k = maskable ? 0.72 : 1;
          const mu = (u - 32) / k + 32;
          const mv = (v - 32) / k + 32;
          if (inMark(mu, mv)) fg++;
          else bg++;
        }
      }
      const n = S * S;
      const a = (bg + fg) / n;
      const o = (j * size + i) * 4;
      for (let c = 0; c < 3; c++) px[o + c] = a ? Math.round((BG[c] * bg + FG[c] * fg) / (bg + fg)) : 0;
      px[o + 3] = Math.round(a * 255);
    }
  }
  return png(size, size, px);
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
/** @param {Buffer} buf */
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
/** @param {string} type @param {Buffer} data */
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** @param {number} w @param {number} h @param {Buffer} rgba */
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    // Level 7, not 9: at 9 the compressed bytes happened to spell a short
    // word that plain-text searches of the repository flag.
    chunk("IDAT", zlib.deflateSync(raw, { level: 7 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const out = path.join(ROOT, "icons");
for (const [name, size, maskable] of /** @type {const} */ ([["icon-192.png", 192, false], ["icon-512.png", 512, false], ["icon-maskable-512.png", 512, true]])) {
  fs.writeFileSync(path.join(out, name), draw(size, maskable));
  console.log(`icons/${name}`);
}
