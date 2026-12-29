import { expect, test } from '@playwright/test';

test('a photograph below the fold arrives, and nothing is left over it', async ({ page }) => {
  await page.goto('/photography/');
  const print = page.locator('.front__print').nth(3);
  await expect(print).toHaveClass(/is-waiting/);
  await print.scrollIntoViewIfNeeded();
  await expect(print).not.toHaveClass(/is-waiting/, { timeout: 10000 });
  await expect(print.locator('.arrival')).toHaveCount(0, { timeout: 15000 });
  await expect.poll(() => print.locator('a').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
});

test('under reduced motion every photograph is simply there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/photography/');
  await expect(page.locator('.front__print').first()).toBeVisible();
  await expect(page.locator('.front__print.is-waiting')).toHaveCount(0);
});

test('an old address for the gallery lands in the archive', async ({ page }) => {
  await page.goto('/photography/#gallery-water');
  await expect(page).toHaveURL(/\/photography\/archive\/#gallery-water$/);
  await page.goto('/photography/?photo=dscf0671');
  await expect(page).toHaveURL(/\/photography\/archive\/\?photo=dscf0671$/);
  await expect(page.locator('#lightbox')).toHaveClass(/active/, { timeout: 10000 });
});

test('on a wide screen the verse is written on the closing photograph', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'a phone sets it above the photograph');
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/photography/');
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  const on = await page.evaluate(() => {
    const words = document.querySelector<HTMLElement>('.front-verse p')!;
    const main = words.closest('main')!;
    const w = words.getBoundingClientRect();
    const f = document.querySelector('.colophon__photo')!.getBoundingClientRect();
    return { inside: w.top > f.top && w.bottom < f.bottom, layer: getComputedStyle(main).zIndex, clipped: getComputedStyle(words.closest('section')!).contentVisibility };
  });
  expect(on).toEqual({ inside: true, layer: '1', clipped: 'visible' });
});
