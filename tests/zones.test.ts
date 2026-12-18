import { describe, it, expect } from 'vitest';
import { lightness, lightnessFromY, zoneOf, zoneMap, lightnessMap, zoneWeights, summarise, pooledShares, splitOf, toLab, lean, ROMAN, ZONE_NAME } from '../src/utils/zones';
import zoneData from '../src/data/zones.json';
import { categories } from '../src/data/photography';

// /measured-light/ (2026-12-16). Print values read as CIE L*, Zone n at L* 10n.

describe('the zone scale', () => {
  it('black is Zone 0, white is Zone X, an 18% grey card is Zone V', () => {
    expect(zoneOf(lightness(0, 0, 0))).toBe(0);
    expect(zoneOf(lightness(255, 255, 255))).toBe(10);
    expect(lightnessFromY(0.18)).toBeCloseTo(49.5, 1);
    expect(zoneOf(lightnessFromY(0.18))).toBe(5);
    // sRGB 119 is the conventional middle grey: L* about 50.
    expect(zoneOf(lightness(119, 119, 119))).toBe(5);
  });
  it('zones are nearest-value and clamped', () => {
    expect(zoneOf(14.9)).toBe(1);
    expect(zoneOf(15.1)).toBe(2);
    expect(zoneOf(-3)).toBe(0);
    expect(zoneOf(130)).toBe(10);
  });
  it('eleven Roman numerals and eleven names', () => {
    expect(ROMAN.length).toBe(11);
    expect(ZONE_NAME.length).toBe(11);
  });
});

describe('measuring a frame', () => {
  const px = (rgb: number[][]) => Uint8ClampedArray.from(rgb.flatMap(([r, g, b]) => [r, g, b, 255]));
  it('maps every pixel and summarises shares, key zone and zone colour', () => {
    const data = px([[0, 0, 0], [0, 0, 0], [119, 119, 119], [255, 255, 255]]);
    expect(Array.from(zoneMap(data))).toEqual([0, 0, 5, 10]);
    const s = summarise(data);
    expect(s.shares[0]).toBe(0.5);
    expect(s.shares[5]).toBe(0.25);
    expect(s.keyZone).toBe(0);
    expect(s.colours[10]).toBe('#ffffff');
    expect(s.colours[3]).toBeNull();
  });
  it('display weights: full inside the zone, eased to zero just past its edge', () => {
    const w = zoneWeights(5);
    expect(w[100]).toBe(1); // L* 50
    expect(w[90]).toBe(1); // L* 45, the lower edge
    expect(w[87]).toBe(0); // L* 43.5, 1.5 past the edge
    expect(w[89]).toBeGreaterThan(0);
    expect(w[89]).toBeLessThan(1);
    expect(zoneWeights(0)[0]).toBe(1);
    expect(zoneWeights(10)[200]).toBe(1);
    expect(Array.from(lightnessMap(Uint8ClampedArray.from([255, 255, 255, 255])))).toEqual([200]);
  });
  it('pooling weights every photograph equally', () => {
    const a = new Array(11).fill(0); a[0] = 1;
    const b = new Array(11).fill(0); b[10] = 1;
    const p = pooledShares([a, b]);
    expect(p[0]).toBe(0.5);
    expect(p[10]).toBe(0.5);
  });
});

describe('the colour of the shadows and the light', () => {
  const px = (rgb: number[][]) => Uint8ClampedArray.from(rgb.flatMap(([r, g, b]) => [r, g, b, 255]));
  it('CIELAB: white is L* 100 and neutral; blue has negative b*, yellow positive', () => {
    const [L, a, b] = toLab(255, 255, 255);
    expect(L).toBeCloseTo(100, 1);
    expect(Math.abs(a)).toBeLessThan(0.5);
    expect(Math.abs(b)).toBeLessThan(0.5);
    expect(toLab(0, 0, 255)[2]).toBeLessThan(-50);
    expect(toLab(255, 255, 0)[2]).toBeGreaterThan(50);
  });
  it('blue shadows under warm light give a positive shift; total black is left out', () => {
    const data = px([[20, 30, 70], [20, 30, 70], [0, 0, 0], [250, 225, 170], [250, 225, 170]]);
    const s = splitOf(data)!;
    expect(s.shadowB).toBeLessThan(0);
    expect(s.lightB).toBeGreaterThan(0);
    expect(s.shift).toBeGreaterThan(0);
    expect(s.shadowShare).toBe(0.4);
  });
  it('no split is reported without both shadows and light', () => {
    expect(splitOf(px([[250, 250, 250], [0, 0, 0]]))).toBeNull();
  });
  it('lean words', () => {
    expect(lean(-5)).toBe('leans blue');
    expect(lean(5)).toBe('leans warm');
    expect(lean(0)).toBe('is close to neutral');
  });
});

describe('zones.json covers the archive (re-run scripts/build-zone-data.mjs when this fails)', () => {
  const files = [...new Set(categories.flatMap((c) => c.images.map((i) => i.file)))];
  const photos = zoneData.photos;
  it('one row per photograph, no strays', () => {
    expect(new Set(photos.map((p) => p.file))).toEqual(new Set(files));
  });
  it('the split band holds every photograph with a split, ordered by shift', () => {
    const s = zoneData.splitStats;
    const withSplit = photos.filter((p) => p.split).map((p) => p.file);
    expect(new Set(s.order)).toEqual(new Set(withSplit));
    const shifts = s.order.map((f) => photos.find((p) => p.file === f)!.split!.shift);
    for (let i = 1; i < shifts.length; i += 1) expect(shifts[i]).toBeGreaterThanOrEqual(shifts[i - 1]);
    expect(s.warmer + s.cooler).toBeLessThanOrEqual(s.measured);
  });
  it('the light map shares are thirds of one whole', () => {
    const m = zoneData.lightMap;
    expect(m.upper + m.middle + m.lower).toBeCloseTo(1, 2);
    expect(m.left + m.centre + m.right).toBeCloseTo(1, 2);
    expect(m.photographs).toBeLessThanOrEqual(photos.length);
  });
  it('ordered darkest to lightest, shares sum to one', () => {
    for (let i = 1; i < photos.length; i += 1) expect(photos[i].meanL).toBeGreaterThanOrEqual(photos[i - 1].meanL);
    for (const p of photos) expect(p.shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
  });
});
