// The ten photographs of /the-light-itself/, from full-size files.
//   node scripts/build-lights.mjs <folder>   (one .jpg for each name below)
import path from 'node:path';
import sharp from 'sharp';
const [dir] = process.argv.slice(2);
for (const name of ['sun', 'moon', 'lightning', 'fire', 'firework', 'water', 'lamp', 'window', 'skylight', 'light']) {
  const from = path.join(dir, `${name}.jpg`);
  const meta = await sharp(from).metadata();
  const long = Math.min(2400, Math.max(meta.width, meta.height));
  for (const side of [long, 1200]) {
    const im = () => sharp(from).rotate().toColourspace('srgb').resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true });
    const size = side === 1200 ? 'small' : 'large';
    await im().avif({ quality: 60, effort: 6 }).toFile(`public/images/lights/${name}-${size}.avif`);
    const o = await im().webp({ quality: 80 }).toFile(`public/images/lights/${name}-${size}.webp`);
    console.log(name, size, o.width, o.height, Math.round(o.size / 1024), 'KB');
  }
}
