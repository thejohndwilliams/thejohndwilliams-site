// Measures every photograph in the archive for /measured-light/.
//
//   node --experimental-strip-types scripts/build-zone-data.mjs   (node 22)
//   node scripts/build-zone-data.mjs                              (node 24)
//
// Reads the published 1200px gallery files (sRGB), not the masters, so the
// numbers describe what a visitor's screen receives. Writes:
//   src/data/zones.json                      per-photograph zone summaries
//   public/images/measured-light/band-2.{avif,webp}
//   public/images/measured-light/split-2.{avif,webp}
//                                            the light colour over the shadow
//                                            colour of every photograph that
//                                            has both, ordered by the shift
//   public/images/measured-light/lightmap-2.{avif,webp}
//                                            every photograph's Zone VII and
//                                            brighter pixels laid over one
//                                            another in a square frame
//                                            the archive as one band: a
//                                            centre slice of every photograph,
//                                            darkest to lightest
// tests/zones.test.ts fails if a photograph is added without a re-run.
// Zone math lives in src/utils/zones.ts and is shared with the page.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { summarise, splitOf, lightness, zoneOf } from '../src/utils/zones.ts';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = fs.readFileSync(path.join(root, 'src/data/photography.ts'), 'utf8');
const files = [...new Set([...src.matchAll(/file: '([^']+)'/g)].map((m) => m[1]))];

const SLICE_W = 32; // band slice width at 2x
const BAND_H = 480;

const rows = [];
for (const file of files) {
  const p = path.join(root, 'public/images/photography/gallery', `${file}.webp`);
  const { data } = await sharp(p).removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const s = summarise(data);
  rows.push({
    file,
    meanL: Math.round(s.meanL * 10) / 10,
    keyZone: s.keyZone,
    shares: s.shares.map((v) => Math.round(v * 10000) / 10000),
    colours: s.colours,
    split: splitOf(data),
  });
}
rows.sort((a, b) => a.meanL - b.meanL || a.file.localeCompare(b.file));

const slices = await Promise.all(
  rows.map(async (r, i) => {
    const buf = await sharp(path.join(root, 'public/images/photography/gallery', `${r.file}.webp`))
      .resize({ height: BAND_H })
      .toBuffer({ resolveWithObject: true });
    const left = Math.max(0, Math.round(buf.info.width / 2 - SLICE_W / 2));
    const slice = await sharp(buf.data).extract({ left, top: 0, width: SLICE_W, height: BAND_H }).toBuffer();
    return { input: slice, left: i * SLICE_W, top: 0 };
  }),
);
const band = sharp({ create: { width: rows.length * SLICE_W, height: BAND_H, channels: 3, background: '#0a0a0a' } }).composite(slices);
const outDir = path.join(root, 'public/images/measured-light');
fs.mkdirSync(outDir, { recursive: true });
const png = await band.png().toBuffer();
await sharp(png).avif({ quality: 58 }).toFile(path.join(outDir, 'band-2.avif'));
await sharp(png).webp({ quality: 74 }).toFile(path.join(outDir, 'band-2.webp'));

// The light map. Each frame is resized to a G x G square so that a position
// means the same fraction of the frame in every photograph. At each cell we
// keep the average colour of the highlight pixels (Zone VII and brighter)
// that land there, scaled by how many photographs put a highlight there.
const G = 200;
const HI = 7;
const acc = new Float64Array(G * G * 3);
const hits = new Float64Array(G * G);
let withHighlights = 0;
for (const r of rows) {
  const { data } = await sharp(path.join(root, 'public/images/photography/gallery', `${r.file}.webp`))
    .resize(G, G, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let any = false;
  for (let p = 0, i = 0; p < G * G; p += 1, i += 3) {
    if (zoneOf(lightness(data[i], data[i + 1], data[i + 2])) >= HI) {
      acc[p * 3] += data[i]; acc[p * 3 + 1] += data[i + 1]; acc[p * 3 + 2] += data[i + 2];
      hits[p] += 1;
      any = true;
    }
  }
  if (any) withHighlights += 1;
}
let maxHits = 0;
for (const h of hits) maxHits = Math.max(maxHits, h);
const map = Buffer.alloc(G * G * 3);
const third = (fn) => { let s = 0; for (let y = 0; y < G; y += 1) for (let x = 0; x < G; x += 1) if (fn(x, y)) s += hits[y * G + x]; return s; };
const total = third(() => true);
for (let p = 0; p < G * G; p += 1) {
  const k = hits[p] ? (hits[p] / maxHits) / hits[p] : 0;
  map[p * 3] = Math.min(255, acc[p * 3] * k);
  map[p * 3 + 1] = Math.min(255, acc[p * 3 + 1] * k);
  map[p * 3 + 2] = Math.min(255, acc[p * 3 + 2] * k);
}
const lmPng = await sharp(map, { raw: { width: G, height: G, channels: 3 } }).resize(800, 800, { kernel: 'cubic' }).png().toBuffer();
await sharp(lmPng).avif({ quality: 60 }).toFile(path.join(outDir, 'lightmap-2.avif'));
await sharp(lmPng).webp({ quality: 78 }).toFile(path.join(outDir, 'lightmap-2.webp'));
const share = (fn) => Math.round((third(fn) / total) * 1000) / 1000;
const lightMap = {
  highlightZone: HI,
  photographs: withHighlights,
  upper: share((x, y) => y < G / 3),
  middle: share((x, y) => y >= G / 3 && y < (2 * G) / 3),
  lower: share((x, y) => y >= (2 * G) / 3),
  left: share((x) => x < G / 3),
  centre: share((x) => x >= G / 3 && x < (2 * G) / 3),
  right: share((x) => x >= (2 * G) / 3),
};

// The split band: for every photograph with both shadows and light, a
// column whose upper half is the mean colour of its light (Zones VII to X)
// and lower half the mean colour of its shadows (Zones I to III), ordered
// from the largest cool shift to the largest warm one.
const splitRows = rows.filter((r) => r.split).sort((a, b) => a.split.shift - b.split.shift || a.file.localeCompare(b.file));
const hexRgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const SPLIT_H = 360;
const sb = Buffer.alloc(splitRows.length * SLICE_W * SPLIT_H * 3);
splitRows.forEach((r, c) => {
  const top = hexRgb(r.split.light), bot = hexRgb(r.split.shadow);
  for (let y = 0; y < SPLIT_H; y += 1) {
    const rgb = y < SPLIT_H / 2 ? top : bot;
    for (let x = c * SLICE_W; x < (c + 1) * SLICE_W; x += 1) {
      const i = (y * splitRows.length * SLICE_W + x) * 3;
      sb[i] = rgb[0]; sb[i + 1] = rgb[1]; sb[i + 2] = rgb[2];
    }
  }
});
const spPng = await sharp(sb, { raw: { width: splitRows.length * SLICE_W, height: SPLIT_H, channels: 3 } }).png().toBuffer();
await sharp(spPng).avif({ quality: 70 }).toFile(path.join(outDir, 'split-2.avif'));
await sharp(spPng).webp({ quality: 86 }).toFile(path.join(outDir, 'split-2.webp'));
const shifts = splitRows.map((r) => r.split.shift).sort((a, b) => a - b);
const splitStats = {
  measured: splitRows.length,
  warmer: splitRows.filter((r) => r.split.shift > 0).length,
  cooler: splitRows.filter((r) => r.split.shift < 0).length,
  medianShift: shifts[Math.floor(shifts.length / 2)],
  shadowsBlue: splitRows.filter((r) => r.split.shadowB <= -2).length,
  lightWarm: splitRows.filter((r) => r.split.lightB >= 2).length,
  order: splitRows.map((r) => r.file),
  bandHeight: SPLIT_H / 2,
};

fs.writeFileSync(
  path.join(root, 'src/data/zones.json'),
  JSON.stringify({ measured: 'gallery tier, 1200px sRGB', sliceWidth: SLICE_W / 2, bandHeight: BAND_H / 2, lightMap, splitStats, photos: rows }, null, 1) + '\n',
);
console.log('split', JSON.stringify({ ...splitStats, order: undefined }));
console.log('light map', JSON.stringify(lightMap));
console.log(`measured ${rows.length} photographs; darkest ${rows[0].file} L* ${rows[0].meanL}; lightest ${rows.at(-1).file} L* ${rows.at(-1).meanL}`);
