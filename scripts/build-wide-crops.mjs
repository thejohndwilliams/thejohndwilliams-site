// Wide crops of upright photographs, for Home only (John, 2026-12-28, "the
// hour"). Two hours of the day are held by photographs that stand upright: the
// chair at 7:48 in the morning and the crossing at 11:05 at night. Phones show
// them as they are; a wide window shows the middle of each at 16:10, from the
// master, never enlarged. The photograph itself is never cropped on its own
// page or on a wall. Written once: /images is immutable at the edge.
//
//   node scripts/build-wide-crops.mjs --src <folder of masters>
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/images/photography');
const src = process.argv[process.argv.indexOf('--src') + 1];
/** Where the crop starts, as a share of the photograph's height. */
const CROPS = [
  { from: 'DSCF1192.jpg', to: 'dscf1192-wide', top: 0.13 },
  { from: 'DSCF0985.jpg', to: 'dscf0985-wide', top: 0.45 },
];
for (const { from, to, top } of CROPS) {
  if (existsSync(join(out, 'hero', `${to}.webp`))) continue;
  const master = sharp(join(src, from)).rotate();
  const { width = 0, height = 0 } = await sharp(await master.toBuffer()).metadata();
  const cut = await master.extract({ left: 0, top: Math.round(height * top), width, height: Math.round(width / 1.6) }).toBuffer();
  for (const [tier, w, a, p] of [['hero', 2400, 58, 74], ['gallery', 1200, 58, 74], ['mid', 800, 55, 72], ['thumb', 400, 52, 60]]) {
    const r = sharp(cut).resize({ width: w, withoutEnlargement: true });
    await r.clone().avif({ quality: a }).toFile(join(out, tier, `${to}.avif`));
    await r.clone().webp({ quality: p }).toFile(join(out, tier, `${to}.webp`));
  }
  console.log(`[wide] ${to}`);
}
