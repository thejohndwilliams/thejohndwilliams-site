// Measures every photograph in the archive for /measured-light/.
//
//   node --experimental-strip-types scripts/build-zone-data.mjs   (node 22)
//   node scripts/build-zone-data.mjs                              (node 24)
//
// Reads the published 1200px gallery files (sRGB), not the masters, so the
// numbers describe what a visitor's screen receives. Writes:
//   src/data/zones.json                      per-photograph zone summaries
//   public/images/measured-light/band.{avif,webp}
//   public/images/measured-light/lightmap.{avif,webp}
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
import { summarise, lightness, zoneOf } from '../src/utils/zones.ts';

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
await sharp(png).avif({ quality: 58 }).toFile(path.join(outDir, 'band.avif'));
await sharp(png).webp({ quality: 74 }).toFile(path.join(outDir, 'band.webp'));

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
await sharp(lmPng).avif({ quality: 60 }).toFile(path.join(outDir, 'lightmap.avif'));
await sharp(lmPng).webp({ quality: 78 }).toFile(path.join(outDir, 'lightmap.webp'));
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

fs.writeFileSync(
  path.join(root, 'src/data/zones.json'),
  JSON.stringify({ measured: 'gallery tier, 1200px sRGB', sliceWidth: SLICE_W / 2, bandHeight: BAND_H / 2, lightMap, photos: rows }, null, 1) + '\n',
);
console.log('light map', JSON.stringify(lightMap));
console.log(`measured ${rows.length} photographs; darkest ${rows[0].file} L* ${rows[0].meanL}; lightest ${rows.at(-1).file} L* ${rows.at(-1).meanL}`);
