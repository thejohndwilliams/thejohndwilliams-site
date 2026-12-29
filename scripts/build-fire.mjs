// The four photographs of /the-light-itself/, from full-size exports.
//   node scripts/build-fire.mjs <folder of exports>
import path from 'node:path';
import sharp from 'sharp';
const [dir] = process.argv.slice(2);
const FROM = { 'img-0488': 'IMG_0488-Enhanced', 'img-0491': 'IMG_0491', 'img-0494': 'IMG_0494', 'img-0498': 'IMG_0498-Enhanced-2' };
for (const [name, file] of Object.entries(FROM)) for (const w of [2400, 1200]) {
  const im = () => sharp(path.join(dir, `${file}.jpg`)).rotate().toColourspace('srgb').resize({ width: w, kernel: 'lanczos3' });
  await im().avif({ quality: 58, effort: 6 }).toFile(`public/images/fire/${name}-${w}.avif`);
  const o = await im().webp({ quality: 78 }).toFile(`public/images/fire/${name}-${w}.webp`);
  console.log(name, o.width, o.height, Math.round(o.size / 1024), 'KB webp');
}
