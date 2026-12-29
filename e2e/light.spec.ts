import { expect, test } from '@playwright/test';

// /the-light-itself/: the page's place is the second of the fire.
test('scrolling moves through the seconds of the fire, and back', async ({ page }) => {
  await page.goto('/the-light-itself/', { waitUntil: 'networkidle' });
  const root = page.locator('[data-light]');
  await expect(page.locator('h1')).toBeVisible();
  test.skip(!(await root.evaluate((el) => el.classList.contains('is-followed'))), 'no WebGL here: the page is a plain list');
  const clock = page.locator('[data-second]');
  const to = (p: number) => root.evaluate((el, q) => scrollTo({ top: (el.getBoundingClientRect().top + scrollY) + ((el as HTMLElement).offsetHeight - innerHeight) * q, behavior: 'instant' }), p);
  await expect(clock).toHaveText(', 11:09:40 pm');
  await to(0.36);
  await expect(clock).toHaveText(', 11:10:06 pm');
  await to(0.65);
  await expect(clock).toHaveText(', 11:10:08 pm');
  await to(0.98);
  await expect(clock).toHaveText(', 11:10:12 pm');
  await to(0);
  await expect(clock).toHaveText(', 11:09:40 pm');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('with less motion asked for, it is four photographs one under the other', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/the-light-itself/');
  await expect(page.locator('[data-light]')).not.toHaveClass(/is-followed/);
  const tops = await page.locator('.light__photo').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  expect(tops).toHaveLength(4);
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  await page.context().close();
});
