#!/usr/bin/env node
/**
 * build-og-images.mjs
 *
 * The picture that arrives with a link: 1200 x 630 JPEG, one per photograph
 * (dist/og/photography/<file>.jpg) and one per page (dist/og/pages/<slug>.jpg).
 *
 * Redrawn 2026-12-29 as a plate. The photograph is shown whole, on the site's
 * black, with nothing laid over it. A page's card carries one line beneath it;
 * a photograph's card carries none, because every service prints the title
 * under the picture already. What it replaced: a grey scrim across half of
 * every photograph, a crop that cut the subject out of some of them, and
 * letters set in whatever serif the build server had (DejaVu, live, unseen).
 *
 * So the letters are never text here. scripts/og-type.py draws them from the
 * site's own EB Garamond and commits the outlines to og-type.json; add or
 * change a card in og-cards.json, then run it again.
 *
 * JPEG because LinkedIn and some Messages builds do not show WebP. sharp only.
 */

import sharp from 'sharp';
import { promises as fs } from 'node:fs';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PHOTOGRAPHY_TS = path.join(ROOT, 'src/data/photography.ts');
const HERO_DIR = path.join(ROOT, 'public/images/photography/hero');
const OUT_DIR = path.join(ROOT, 'dist/og/photography');
const PAGES_OUT_DIR = path.join(ROOT, 'dist/og/pages');

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const JPEG_QUALITY = 88;

/**
 * Parse photography.ts without importing it (avoids a ts-node / tsc
 * dependency in the build pipeline). The file is machine-authored with
 * predictable formatting; regex-parsing the category + image literals is
 * sturdier than an AST walk for this narrow case.
 *
 * First-seen-wins dedup mirrors the slug resolution in
 * src/data/photography.ts:getPhotoBySlug().
 */
async function parsePhotographyManifest() {
  const src = await fs.readFile(PHOTOGRAPHY_TS, 'utf8');

  // Split on the category literal opener; the first chunk is the preamble.
  const categoryChunks = src.split(/\{\s*\n\s*id:\s*'/).slice(1);
  const seen = new Set();
  const photos = [];

  for (const chunk of categoryChunks) {
    // category id is everything up to the first closing quote.
    const idMatch = chunk.match(/^([^']+)'/);
    const nameMatch = chunk.match(/name:\s*'([^']+)'/);
    if (!idMatch || !nameMatch) continue;
    const categoryName = nameMatch[1];

    // image literals: { file: '...', alt: '...', ... }
    const imageRegex = /\{\s*file:\s*'([^']+)',\s*alt:\s*'([^']+)'/g;
    let m;
    while ((m = imageRegex.exec(chunk)) !== null) {
      const file = m[1];
      const alt = m[2];
      if (seen.has(file)) continue; // first-seen-wins
      seen.add(file);
      photos.push({ file, alt, categoryName });
    }
  }

  return photos;
}

const CARDS = JSON.parse(await fs.readFile(path.join(__dirname, 'og-cards.json'), 'utf8'));
const TYPE = JSON.parse(await fs.readFile(path.join(__dirname, 'og-type.json'), 'utf8'));

const GROUND = '#000000';
const INK = '#f4eade';
const PAPER = { ground: '#f4ece0', ink: '#17130e' }; // Summer's card: a print on paper
const MARGIN = 36;      // black around the photograph
const LINE_SIZE = 54;   // 13 px on a phone, where a card is about 300 px wide
const LINE_BASE = 588;  // baseline of the line under it
const PLATE_H = 484;    // height left for the photograph when a line follows

/** One centred line, as outlines. */
function lineSvg(text, ink = INK) {
  const glyphs = TYPE.lines[text];
  if (!glyphs) throw new Error(`No outlines for "${text}". Run scripts/og-type.py.`);
  const k = LINE_SIZE / TYPE.upem;
  const x = (OG_WIDTH - glyphs.w * k) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}">` +
    `<path transform="translate(${x} ${LINE_BASE}) scale(${k})" d="${glyphs.d}" fill="${ink}"/></svg>`,
  );
}

/** The photograph whole, on black, with or without a line beneath it. */
async function renderPlate({ file, line, paper, outPath }) {
  const source = path.join(HERO_DIR, `${file}.webp`);
  if (!existsSync(source)) throw new Error(`Missing hero source: ${source}`);
  const { data, info } = await sharp(source)
    .resize(OG_WIDTH - MARGIN * 2, line ? PLATE_H : OG_HEIGHT - MARGIN * 2, { fit: 'inside', withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const layers = [{
    input: data,
    left: Math.round((OG_WIDTH - info.width) / 2),
    top: line ? MARGIN : Math.round((OG_HEIGHT - info.height) / 2),
  }];
  if (line) layers.push({ input: lineSvg(line, paper ? PAPER.ink : INK), left: 0, top: 0 });
  await sharp({ create: { width: OG_WIDTH, height: OG_HEIGHT, channels: 3, background: paper ? PAPER.ground : GROUND } })
    .composite(layers)
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true, progressive: true, chromaSubsampling: '4:4:4' })
    .toFile(outPath);
}

const renderOg = ({ file }) => renderPlate({ file, outPath: path.join(OUT_DIR, `${file}.jpg`) });
const renderPageOg = ({ slug, hero, line, paper }) => renderPlate({ file: hero, line, paper, outPath: path.join(PAGES_OUT_DIR, `${slug}.jpg`) });

async function main() {
  const t0 = Date.now();

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(PAGES_OUT_DIR, { recursive: true });

  for (const page of CARDS) {
    await renderPageOg(page);
  }
  console.log(`[og] ✓ wrote ${CARDS.length} page OG images → ${path.relative(ROOT, PAGES_OUT_DIR)}/`);

  const photos = await parsePhotographyManifest();
  if (photos.length === 0) {
    throw new Error('No photographs parsed from photography.ts — check the parser regex.');
  }

  console.log(`[og] rendering ${photos.length} OG images → ${path.relative(ROOT, OUT_DIR)}/`);

  // Small concurrency keeps sharp from oversubscribing the CPU on the
  // Cloudflare Pages build container (2 vCPU). 4 parallel is the
  // sharp sweet spot.
  const CONCURRENCY = 4;
  const errors = [];
  let done = 0;

  async function worker(slice) {
    for (const photo of slice) {
      try {
        await renderOg(photo);
        done += 1;
      } catch (err) {
        errors.push({ file: photo.file, err });
      }
    }
  }

  const buckets = Array.from({ length: CONCURRENCY }, () => []);
  photos.forEach((p, i) => buckets[i % CONCURRENCY].push(p));
  await Promise.all(buckets.map(worker));

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

  if (errors.length) {
    console.error(`[og] ${errors.length} failures:`);
    for (const { file, err } of errors) {
      console.error(`  - ${file}: ${err.message}`);
    }
    process.exit(1);
  }

  console.log(`[og] ✓ wrote ${done} images in ${elapsed}s`);
}

main().catch((err) => {
  console.error('[og] fatal:', err);
  process.exit(1);
});
