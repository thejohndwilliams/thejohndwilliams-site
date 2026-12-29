// Derived plates for the home page. Both come from the published photographs;
// nothing is drawn or invented.
//
//   node scripts/build-light-plates.mjs     (node 24)
//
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
import { ONE_LIGHT, TWO_LIGHTS } from '../src/data/series.ts';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const img = (...p) => path.join(root, 'public/images', ...p);
fs.mkdirSync(img('light'), { recursive: true });
fs.mkdirSync(img('split'), { recursive: true });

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
