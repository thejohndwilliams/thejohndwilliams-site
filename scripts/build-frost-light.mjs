// Derived plates for the home page. Both come from the published photographs;
// nothing is drawn or invented.
//
//   node scripts/build-frost-light.mjs     (node 24)
//
// public/images/frost/<file>{,-near}.webp   the hero seen through frosted
//   glass, deep and shallow: the photograph blurred in linear light, highlights
//   allowed to spill. First paint of the pane on every device, and the whole
//   opening wherever WebGL is not used (home.css).
// src/data/frost-light.json   where each crop is brightest, in percent. The
//   opening starts there.
// public/images/light/<file>.{avif,webp}   only the pixels in Zones VII to X
//   (CIE L* 65 and above, the measure used on /measured-light/), black
//   elsewhere. The wall shows it when a visitor asks to see "5.0% light".
// public/images/split/<file>.{avif,webp}   the frame in the two colours it is
//   made of: Zones I to III in the mean colour of its shadows, VII to X in the
//   mean colour of its light, the zones between them graded from one to the other.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import zones from '../src/data/zones.json' with { type: 'json' };
import { lightness } from '../src/utils/zones.ts';
import { BEHIND_GLASS } from '../src/data/frost-window.ts';
import { ONE_LIGHT, TWO_LIGHTS } from '../src/data/series.ts';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const img = (...p) => path.join(root, 'public/images', ...p);
fs.mkdirSync(img('frost'), { recursive: true });
fs.mkdirSync(img('light'), { recursive: true });
fs.mkdirSync(img('split'), { recursive: true });

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const enc = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const lift = (l) => 1 + 5 * l ** 3;
function unlift(M) {
  let x = Math.min(M, 1);
  for (let i = 0; i < 8; i += 1) x -= (x * (1 + 5 * x ** 3) - M) / (1 + 20 * x ** 3);
  return x;
}

async function frost(src, out, W = 120, sigma = 0.05) {
  const { data, info } = await sharp(src).resize(W).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let a = new Float64Array(w * h * 3);
  for (let i = 0; i < w * h; i += 1) {
    const c = [0, 1, 2].map((k) => lin(data[i * 3 + k] / 255));
    const g = lift(Math.max(...c));
    for (let k = 0; k < 3; k += 1) a[i * 3 + k] = c[k] * g;
  }
  const s = sigma * W;
  const r = Math.ceil(s * 2.6);
  const ker = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s)));
  const sum = ker.reduce((x, y) => x + y, 0);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const b = new Float64Array(a.length);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) for (let k = 0; k < 3; k += 1) {
      let v = 0;
      for (let i = -r; i <= r; i += 1) {
        const xx = Math.min(w - 1, Math.max(0, x + dx * i));
        const yy = Math.min(h - 1, Math.max(0, y + dy * i));
        v += a[(yy * w + xx) * 3 + k] * ker[i + r];
      }
      b[(y * w + x) * 3 + k] = v / sum;
    }
    a = b;
  }
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i += 1) {
    const M = Math.max(a[i * 3], a[i * 3 + 1], a[i * 3 + 2], 1e-6);
    const q = unlift(M) / M;
    for (let k = 0; k < 3; k += 1) px[i * 3 + k] = Math.round(255 * Math.min(1, enc(a[i * 3 + k] * q)));
  }
  await sharp(px, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 82 }).toFile(out);
}

// Only the first paint needs a still. The visitor's hour is frosted live.
async function brightest(src, aspect) {
  const W = 64;
  const H = Math.round(W / aspect);
  const { data } = await sharp(src).resize(W, H, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0; let sx = 0; let sy = 0;
  for (let i = 0; i < W * H; i += 1) {
    const l = ((data[i * 3] * 0.3 + data[i * 3 + 1] * 0.59 + data[i * 3 + 2] * 0.11) / 255) ** 8;
    n += l; sx += l * ((i % W) + 0.5); sy += l * (Math.floor(i / W) + 0.5);
  }
  return { x: Math.round((100 * sx) / n / W), y: Math.round((100 * sy) / n / H) };
}
const crops = [
  { key: 'wide', src: img('photography/hero', '7r52326.webp'), out: '7r52326', aspect: 16 / 9 },
  { key: 'phone', src: img('photography/portrait', '7r52326.webp'), out: '7r52326-portrait', aspect: 390 / 776 },
];
// The photographs that stand behind the glass on /beyond/.
for (const { file } of BEHIND_GLASS) {
  await frost(img('photography/gallery', `${file}.webp`), img('frost', `${file}.webp`));
  await frost(img('photography/gallery', `${file}.webp`), img('frost', `${file}-near.webp`), 220, 0.014);
}
const centres = {};
for (const c of crops) {
  await frost(c.src, img('frost', `${c.out}.webp`));
  await frost(c.src, img('frost', `${c.out}-near.webp`), 220, 0.014);
  centres[c.key] = await brightest(c.src, c.aspect);
}
fs.writeFileSync(path.join(root, 'src/data/frost-light.json'), `${JSON.stringify(centres)}\n`);

for (const { file } of ONE_LIGHT) {
  const { data, info } = await sharp(img('photography/gallery', `${file}.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const t = Math.min(1, Math.max(0, (lightness(data[i], data[i + 1], data[i + 2]) - 63.5) / 3));
    const m = t * t * (3 - 2 * t);
    for (let k = 0; k < 3; k += 1) data[i + k] = Math.round(data[i + k] * m);
  }
  const plate = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
  await plate.clone().avif({ quality: 46 }).toFile(img('light', `${file}.avif`));
  await plate.clone().webp({ quality: 62 }).toFile(img('light', `${file}.webp`));
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
for (const { file } of TWO_LIGHTS) {
  const { split } = zones.photos.find((q) => q.file === file);
  const [dark, bright] = [rgb(split.shadow), rgb(split.light)];
  const { data, info } = await sharp(img('photography/gallery', `${file}.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const L = lightness(data[i], data[i + 1], data[i + 2]);
    const black = Math.min(1, Math.max(0, L / 8));
    const x = Math.min(1, Math.max(0, (L - 35) / 30));
    const t = x * x * (3 - 2 * x);
    for (let k = 0; k < 3; k += 1) data[i + k] = Math.round((dark[k] + (bright[k] - dark[k]) * t) * black);
  }
  const plate = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
  await plate.clone().avif({ quality: 46 }).toFile(img('split', `${file}.avif`));
  await plate.clone().webp({ quality: 62 }).toFile(img('split', `${file}.webp`));
}
