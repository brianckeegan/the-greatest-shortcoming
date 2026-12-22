/* render/stipple-portrait.mjs — the 32,768 (2^15) points the landing page doubles its way to.
   Light on dark: dots follow the bright parts of assets/img/bartlett.jpg, so the photo needs no
   inversion or background mask, and the exponential-curve sculpture in front of him survives.
   Weighted Lloyd relaxation, seeded, so a re-run gives the same file.

   Usage:  npm run stipple:portrait     (→ assets/data/landing-portrait.json)
   Rows:   [x, y, size, onCurve]  — x,y in tenths of a photo pixel from the centre. */
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const IMG = join(REPO, 'assets', 'img', 'bartlett.jpg');
const OUT = join(REPO, 'assets', 'data', 'landing-portrait.json');
const N = 2 ** 15, ITERATIONS = 14;
// the sculpture, traced by hand in photo pixels (750 × 930)
const CURVE = 'M196 782 C300 775 372 737 437 670 C515 596 585 512 640 409 L655 431 C602 535 535 612 456 690 C386 754 300 801 201 805 Z';

const { data: lum, info } = await sharp(IMG).greyscale().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}"/><path d="${CURVE}" fill="#fff"/></svg>`)).greyscale().raw().toBuffer();

let seed = 3;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const weight = new Float64Array(W * H);
let total = 0;
for (let i = 0; i < weight.length; i++) {
  let d = Math.max(0, (lum[i] / 255 - 0.05) / 0.95) ** 1.25;
  if (mask[i] > 128) d = Math.max(d, 0.85);
  if (i % W < 9) d = 0;                       // black strip down the left edge of the scan
  if (d < 0.004) d = 0;
  weight[i] = d; total += d;
}
// systematic draw: evenly spaced through the cumulative weight
const X = new Float64Array(N), Y = new Float64Array(N);
for (let i = 0, k = 0, c = 0; i < weight.length && k < N; i++) {
  c += weight[i];
  while (k < N && ((k + 0.5) / N) * total <= c) { X[k] = (i % W) + rand(); Y[k] = ((i / W) | 0) + rand(); k++; }
}
const C = 4, GW = Math.ceil(W / C), GH = Math.ceil(H / C);
for (let it = 0; it < ITERATIONS; it++) {
  const head = new Int32Array(GW * GH).fill(-1), next = new Int32Array(N);
  for (let k = 0; k < N; k++) { const g = Math.min(GH - 1, (Y[k] / C) | 0) * GW + Math.min(GW - 1, (X[k] / C) | 0); next[k] = head[g]; head[g] = k; }
  const sx = new Float64Array(N), sy = new Float64Array(N), sw = new Float64Array(N);
  for (let i = 0; i < weight.length; i++) {
    if (!weight[i]) continue;
    const px = (i % W) + 0.5, py = ((i / W) | 0) + 0.5, gx = (px / C) | 0, gy = (py / C) | 0;
    let best = -1, bd = Infinity;
    for (let r = 0; r < GW && (best < 0 || (r - 1) * C < Math.sqrt(bd)); r++)
      for (let y = Math.max(0, gy - r); y <= Math.min(GH - 1, gy + r); y++)
        for (let x = Math.max(0, gx - r); x <= Math.min(GW - 1, gx + r); x++) {
          if (Math.max(Math.abs(x - gx), Math.abs(y - gy)) !== r) continue;
          for (let k = head[y * GW + x]; k >= 0; k = next[k]) { const d = (X[k] - px) ** 2 + (Y[k] - py) ** 2; if (d < bd) { bd = d; best = k; } }
        }
    sx[best] += px * weight[i]; sy[best] += py * weight[i]; sw[best] += weight[i];
  }
  for (let k = 0; k < N; k++) if (sw[k]) { X[k] = sx[k] / sw[k]; Y[k] = sy[k] / sw[k]; }
}
const rows = [];
for (let k = 0; k < N; k++) {
  const i = Math.min(H - 1, Y[k] | 0) * W + Math.min(W - 1, X[k] | 0);
  rows.push(`[${Math.round((X[k] - W / 2) * 10)},${Math.round((Y[k] - H / 2) * 10)},${Math.round(40 + 60 * lum[i] / 255)},${mask[i] > 128 ? 1 : 0}]`);
}
writeFileSync(OUT, '[\n' + rows.join(',\n') + '\n]\n');
console.log(`${rows.length} points → ${OUT}`);
