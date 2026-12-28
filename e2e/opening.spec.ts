import { expect, test } from '@playwright/test';

// One opening for every room: same height, title in the same place.
test('the title stands in one place from room to room', async ({ page }) => {
  // Measured at rest: the title settles into place as it arrives.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seen: { path: string; height: number; foot: number; left: number }[] = [];
  for (const path of ['/', '/photography/', '/work/', '/about/', '/measured-light/']) {
    await page.goto(path);
    // Reduced motion turns every change into a 0.01ms transition, the fluid root
    // size included, so a reading in the same frame can still be the old one.
    await page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await Promise.allSettled(document.documentElement.getAnimations().map((a) => a.finished));
    });
    seen.push({
      path,
      ...(await page.evaluate(() => {
        const o = document.querySelector('.opening')!.getBoundingClientRect();
        const h = document.querySelector('.opening h1')!.getBoundingClientRect();
        return { height: o.height, foot: o.bottom - h.bottom, left: h.left };
      })),
    });
  }
  for (const s of seen) {
    expect(Math.abs(s.height - seen[0].height), s.path).toBeLessThan(1);
    expect(Math.abs(s.foot - seen[0].foot), s.path).toBeLessThan(1.5);
    expect(Math.abs(s.left - seen[0].left), s.path).toBeLessThan(1);
  }
});

test('on Beyond the line under the picture never moves', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'a phone hangs the photographs one under another');
  await page.goto('/beyond/');
  const tops = new Set<number>();
  for (const name of ['light', 'depth', 'surface', 'texture', 'systems']) {
    await page.locator('.way__name', { hasText: name }).hover();
    await expect(page.locator(`[data-way="${name}"]`)).toHaveClass(/is-on/);
    const box = (await page.locator(`[data-way="${name}"] .ways__line`).boundingBox())!;
    tops.add(Math.round(box.y));
  }
  expect(tops.size).toBe(1);
});
