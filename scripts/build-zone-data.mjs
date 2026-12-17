// Measures every photograph in the archive for /measured-light/.
//
//   node --experimental-strip-types scripts/build-zone-data.mjs   (node 22)
//   node scripts/build-zone-data.mjs                              (node 24)
//
// Reads the published 1200px gallery files (sRGB), not the masters, so the
// numbers describe what a visitor's screen receives. Writes:
//   src/data/zones.json                      per-photograph zone summaries
//   public/images/measured-light/band.{avif,webp}
//                                            the archive as one band: a
//                                            centre slice of every photograph,
//                                            darkest to lightest
// tests/zones.test.ts fails if a photograph is added without a re-run.
// Zone math lives in src/utils/zones.ts and is shared with the page.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { summarise } from '../src/utils/zones.ts';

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

fs.writeFileSync(
  path.join(root, 'src/data/zones.json'),
  JSON.stringify({ measured: 'gallery tier, 1200px sRGB', sliceWidth: SLICE_W / 2, bandHeight: BAND_H / 2, photos: rows }, null, 1) + '\n',
);
console.log(`measured ${rows.length} photographs; darkest ${rows[0].file} L* ${rows[0].meanL}; lightest ${rows.at(-1).file} L* ${rows.at(-1).meanL}`);
