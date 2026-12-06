// Hand-checked cases for src/utils/dof.ts.
// The 0.030 mm case is exact rational arithmetic. The Zeiss cases recompute
// the formulas here, rather than by calling the same helpers, and pin the
// published magnitudes (about 10.884 m, 3.432 m, 9.206 m).
import { describe, expect, it } from 'vitest';
import {
  cocAt,
  cocLimit,
  compute,
  farLimit,
  fieldOfViewDeg,
  formatDistance,
  hyperfocal,
  nearLimit,
  totalDof,
} from '../src/utils/dof';

function expectedZeiss(focal: number, fNumber: number, focusMm: number, width: number, height: number) {
  const c = Math.hypot(width, height) / 1500;
  const hyper = (focal * focal) / (fNumber * c) + focal;
  const near = (focusMm * (hyper - focal)) / (hyper + focusMm - 2 * focal);
  const far = focusMm >= hyper ? Number.POSITIVE_INFINITY : (focusMm * (hyper - focal)) / (hyper - focusMm);
  return { c, hyper, near, far };
}

describe('hand-checked algebra: 50 mm, f/8, 5 m, c = 0.030 mm', () => {
  const focal = 50;
  const fNumber = 8;
  const coc = 0.03;
  const focus = 5000;
  const hyper = hyperfocal(focal, fNumber, coc);
  const near = nearLimit(focus, hyper, focal);
  const far = farLimit(focus, hyper, focal);

  it('hyperfocal is 31400/3 mm', () => {
    const expected = 31400 / 3;
    expect(Math.abs(hyper - expected)).toBeLessThan(1e-9);
    expect(Math.abs(hyper / expected - 1)).toBeLessThan(1e-12);
  });

  it('near limit is 1562500/461 mm', () => {
    expect(Math.abs(near - 1562500 / 461)).toBeLessThan(1e-9);
  });

  it('far limit is 390625/41 mm', () => {
    expect(Math.abs(far - 390625 / 41)).toBeLessThan(1e-9);
  });

  it('total depth is far minus near', () => {
    const expected = 390625 / 41 - 1562500 / 461;
    expect(Math.abs(totalDof(near, far) - expected)).toBeLessThan(1e-9);
  });

  it('focused at hyperfocal, near is half H and far is infinity', () => {
    const dn = nearLimit(hyper, hyper, focal);
    const df = farLimit(hyper, hyper, focal);
    expect(Math.abs(dn - hyper / 2)).toBeLessThan(1e-9);
    expect(df).toBe(Number.POSITIVE_INFINITY);
    expect(totalDof(dn, df)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('Zeiss convention, c = diagonal / 1500', () => {
  it('full frame 50 mm at f/8, focused at 5 m', () => {
    const { c, hyper, near, far } = expectedZeiss(50, 8, 5000, 36, 24);
    const got = compute(50, 8, 5000, 'full-frame');
    expect(Math.abs(got.coc_limit_mm - c)).toBeLessThan(1e-12);
    expect(Math.abs(got.hyperfocal_mm - hyper)).toBeLessThan(1e-8);
    expect(Math.abs(got.near_mm - near)).toBeLessThan(1e-8);
    expect(Math.abs(got.far_mm - far)).toBeLessThan(1e-8);
    expect(Math.abs(hyper / 1000 - 10.884)).toBeLessThan(0.002);
    expect(Math.abs(near / 1000 - 3.432)).toBeLessThan(0.002);
    expect(Math.abs(far / 1000 - 9.206)).toBeLessThan(0.002);
  });

  it('full frame 85 mm at f/1.4, focused at 1.5 m, is a few centimetres', () => {
    const { near, far } = expectedZeiss(85, 1.4, 1500, 36, 24);
    const got = compute(85, 1.4, 1500, 'full-frame');
    expect(Math.abs(got.near_mm - near)).toBeLessThan(1e-8);
    expect(Math.abs(got.far_mm - far)).toBeLessThan(1e-8);
    expect(Math.abs(got.total_mm - (far - near))).toBeLessThan(1e-8);
    expect(got.total_mm).toBeGreaterThan(20);
    expect(got.total_mm).toBeLessThan(30);
  });

  it('Super 35, 35 mm at f/2.8, focused at 2 m', () => {
    const { c, near, far } = expectedZeiss(35, 2.8, 2000, 24.89, 18.66);
    const got = compute(35, 2.8, 2000, 'super-35');
    expect(Math.abs(got.coc_limit_mm - c)).toBeLessThan(1e-12);
    expect(Math.abs(got.near_mm - near)).toBeLessThan(1e-8);
    expect(Math.abs(got.far_mm - far)).toBeLessThan(1e-8);
    expect(Math.abs(got.total_mm / 10 - 37.58)).toBeLessThan(0.1);
  });

  it('APS-C, 50 mm at f/2, focused at 2 m', () => {
    const { near, far } = expectedZeiss(50, 2, 2000, 23.6, 15.6);
    const got = compute(50, 2, 2000, 'aps-c');
    expect(Math.abs(got.near_mm - near)).toBeLessThan(1e-8);
    expect(Math.abs(got.far_mm - far)).toBeLessThan(1e-8);
  });
});

describe('circle of confusion', () => {
  it('is zero on the plane of focus', () => {
    expect(cocAt(1500, 1500, 85, 1.4)).toBe(0);
  });

  it('a background point at 85 mm, f/1.4, focus 1.5 m, point at 10 m', () => {
    const expected = 61412500 / 19810000;
    const got = cocAt(10000, 1500, 85, 1.4);
    expect(Math.abs(got - expected)).toBeLessThan(1e-12);
    expect(Math.abs(got - 3.10007571933367)).toBeLessThan(1e-12);
  });

  it('the same object gap is not equally soft nearer and farther', () => {
    const near = cocAt(1000, 1500, 85, 1.4);
    const far = cocAt(2000, 1500, 85, 1.4);
    expect(Math.abs(near - far)).toBeGreaterThan(0.01);
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(0);
  });
});

describe('field of view and format', () => {
  it('50 mm on full frame, horizontal field of view', () => {
    const expected = (2 * Math.atan(18 / 50) * 180) / Math.PI;
    expect(Math.abs(fieldOfViewDeg(50, 36) - expected)).toBeLessThan(1e-12);
    expect(Math.abs(expected - 39.597752709049864)).toBeLessThan(1e-12);
  });

  it('a smaller sensor narrows the field and tightens the circle', () => {
    const full = compute(50, 2.8, 2000, 'full-frame');
    const aps = compute(50, 2.8, 2000, 'aps-c');
    const s35 = compute(50, 2.8, 2000, 'super-35');
    expect(aps.fov_h_deg).toBeLessThan(full.fov_h_deg);
    expect(s35.fov_h_deg).toBeLessThan(full.fov_h_deg);
    expect(aps.coc_limit_mm).toBeLessThan(full.coc_limit_mm);
    expect(aps.total_mm).toBeLessThan(full.total_mm);
    expect(cocLimit(36, 24)).toBeGreaterThan(cocLimit(23.6, 15.6));
  });

  it('an unknown sensor is rejected', () => {
    expect(() => compute(50, 2.8, 2000, 'medium-format')).toThrow();
  });

  it('focus inside the focal length is rejected', () => {
    expect(() => compute(50, 2.8, 40, 'full-frame')).toThrow();
  });
});

describe('formatting', () => {
  it('writes infinity, metres, and centimetres', () => {
    expect(formatDistance(Number.POSITIVE_INFINITY)).toBe('infinity');
    expect(formatDistance(3389.37)).toBe('3.389 m');
    expect(formatDistance(80)).toBe('8.00 cm');
  });
});
