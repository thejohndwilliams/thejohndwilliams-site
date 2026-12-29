// Every opening but Home's comes up once by its own light and is then the plain
// photograph (2026-12-28, src/scripts/rise.ts).
import { test, expect } from '@playwright/test';

const PAGES = ['/work/', '/about/', '/photography/', '/photography/black-sky/', '/measured-light/'];

for (const path of PAGES) {
  test(`${path} rises, and leaves the photograph alone`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.locator('.opening__dark')).toBeHidden({ timeout: 12000 });
    const img = page.locator('.opening img').first();
    await expect(img).toBeVisible();
    await expect(img).toHaveCSS('opacity', '1');
    expect(errors).toEqual([]);
  });
}

test('with less motion asked for, or without script, the photograph is simply there', async ({ browser }) => {
  for (const options of [{ reducedMotion: 'reduce' as const }, { javaScriptEnabled: false }]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.goto('/work/');
    await expect(page.locator('.opening__dark')).toBeHidden();
    await context.close();
  }
});

test('About hangs the garden photograph whole beside its words', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'on a phone it is as wide as the column');
  await page.goto('/about/');
  const box = (await page.locator('.about-figure__tall').boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(1800 / 3200, 2);
});
