// The archive by color, for the tone wall on /photography/.
//
//   node scripts/build-tone-wall.mjs     (node 24)
//
// src/data/tone-wall.json   every photograph once, in hanging order. The hue
//   is the peak of a CIELAB hue histogram weighted by chroma, read from the
//   400px files. They follow the wheel from blue through
//   violet, red and gold to green. Frames whose mean chroma is under NEUTRAL
//   carry no hue to speak of; they hang last, light to dark.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { toLab } from '../src/utils/zones.ts';
import zones from '../src/data/zones.json' with { type: 'json' };

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BINS = 72;
const NEUTRAL = 9;
const START = 200; // degrees: the wheel is cut just before cyan blue

const rows = [];
for (const { file, meanL } of zones.photos) {
  const { data } = await sharp(path.join(root, 'public/images/photography/thumb', `${file}.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const hist = new Float64Array(BINS);
  let chroma = 0;
  for (let i = 0; i < data.length; i += 3) {
    const [, a, b] = toLab(data[i], data[i + 1], data[i + 2]);
    const c = Math.hypot(a, b);
    chroma += c;
    hist[Math.floor((((Math.atan2(b, a) * 180) / Math.PI + 360) % 360) / (360 / BINS))] += c;
  }
  chroma /= data.length / 3;
  // Smooth over 25 degrees so one narrow spike does not name the frame.
  let best = 0;
  let peak = -1;
  for (let k = 0; k < BINS; k += 1) {
    let s = 0;
    for (let d = -2; d <= 2; d += 1) s += hist[(k + d + BINS) % BINS];
    if (s > peak) { peak = s; best = k; }
  }
  rows.push({ file, meanL, chroma: Math.round(chroma * 10) / 10, hue: Math.round((best + 0.5) * (360 / BINS)) });
}
const turn = (h) => (h - START + 360) % 360;
const quiet = rows.filter((r) => r.chroma < NEUTRAL).sort((a, b) => b.meanL - a.meanL);
const loud = rows.filter((r) => r.chroma >= NEUTRAL).sort((a, b) => turn(a.hue) - turn(b.hue) || a.meanL - b.meanL);
fs.writeFileSync(path.join(root, 'src/data/tone-wall.json'), `${JSON.stringify({ neutral: NEUTRAL, start: START, photos: [...loud, ...quiet].map(({ file, chroma, hue }) => ({ file, chroma, hue })) })}\n`);
console.log(quiet.length, 'neutral,', loud.length, 'by hue');
