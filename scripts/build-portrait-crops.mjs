// Art-directed portrait crops for full-bleed brand heroes on phones (<=640px).
// Subject-aware (sharp attention) 3:4 crop of the landscape hero, AVIF + WebP,
// into public/images/photography/portrait/. Committed assets (like the tiers).
// Excludes /photography/[slug] heroes. Those ARE the artwork; never recrop them.
//
// The crop is the largest 3:4 rectangle that fits inside the hero derivative.
// withoutEnlargement is load-bearing: a short hero must not be scaled up to
// invent pixels. Where this still falls short of a phone DPR slot, the photo
// is listed for re-export from the master rather than upscaled here.
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'public/images/photography/hero');
const outDir = join(root, 'public/images/photography/portrait');
mkdirSync(outDir, { recursive: true });

const HEROES = ['7r52326', 'john-portrait-bw', 'img-1066', '7r50674-enhanced-sr', 'dscf0655', 'dscf0829-veranda',
  // Home, by the clock (src/data/hours.ts) and the fourth body of work.
  'dscf0458', 'dscf1192', '7r51718', '7r51789', 'dscf0173', '7r52268', 'dscf1088', '7r51021', 'dscf1170', 'dscf0985',
  // Work opens on it (2026-12-28).
  'dsc-0014',
  // About.
  '7r50997'];
/** The ram and the leaf are detail from edge to edge: at the usual quality they
 *  are five times the weight of the others, on the picture a phone opens first. */
const QUALITY = { 'dsc-0014': [44, 58], '7r50997': [44, 58], '7r51718': [48, 64] };
// dscf1324 (the windows in Osaka) is not cropped: its portrait pair is the
// upright John made in the same minute, DSCF1321 (2026-12-29).
/** Where the crop starts, as a share of the width, when the eye chose better
 *  than the attention strategy: the arch and its peak, not the bright sky. */
const LEFT = { '7r50674-enhanced-sr': 0.03, '7r50997': 0.36, '7r51718': 0.32 };

for (const f of HEROES) {
  // A crop that is already on the site is never encoded again (/images is
  // immutable). Delete the pair and give it a new name to change one.
  if (existsSync(join(outDir, `${f}.avif`))) continue;
  const src = join(srcDir, `${f}.webp`);
  const meta = await sharp(src).metadata();
  const srcW = meta.width || 0;
  const srcH = meta.height || 0;
  const maxW = Math.floor(Math.min(srcW, srcH * 3 / 4));
  const maxH = Math.floor(maxW * 4 / 3);
  const cropped = f in LEFT
    ? sharp(src).extract({ left: Math.round(srcW * LEFT[f]), top: Math.round((srcH - maxH) / 2), width: maxW, height: maxH })
    : sharp(src).resize(maxW, maxH, {
    fit: 'cover',
    position: sharp.strategy.attention,
    withoutEnlargement: true,
  });
  await cropped.clone().avif({ quality: QUALITY[f]?.[0] ?? 62 }).toFile(join(outDir, `${f}.avif`));
  await cropped.clone().webp({ quality: QUALITY[f]?.[1] ?? 74 }).toFile(join(outDir, `${f}.webp`));
  console.log(`[portrait] ${f} -> ${maxW}x${maxH} from ${srcW}x${srcH} (avif+webp)`);
}
