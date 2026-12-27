/**
 * The color a photograph would throw into a room, read from its own measured
 * zones (src/data/zones.json): of the tones that carry light, the one with
 * the most color for the area it holds. A frame with no color answers with
 * its own gray.
 */
import zones from '../data/zones.json';

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

export function roomLight(file: string): { light: string; shadow: string } {
  const zone = zones.photos.find((p) => p.file === file);
  if (!zone) throw new Error(`roomLight: ${file} has not been measured`);
  const tones = zone.shares
    .map((share, z) => ({ z, share, hex: zone.colours[z] }))
    .filter((t): t is { z: number; share: number; hex: string } => !!t.hex && t.share >= 0.002);
  const pull = ({ hex, share }: { hex: string; share: number }) => {
    const c = rgb(hex);
    return (Math.max(...c) - Math.min(...c) + 6) * Math.sqrt(share);
  };
  const best = (from: number, to: number) =>
    tones.filter((t) => t.z >= from && t.z <= to).sort((a, b) => pull(b) - pull(a))[0]?.hex;
  const last = tones[tones.length - 1].hex;
  return { light: best(4, 8) ?? last, shadow: best(1, 3) ?? tones[0].hex };
}

export const tint = (hex: string, alpha: number) => `rgba(${rgb(hex).join(', ')}, ${alpha})`;
