import { expect, test } from '@playwright/test';

// /the-light-itself/: scrolling moves from one light to the next, and back.
test('each light is named while it shows', async ({ page }) => {
  await page.goto('/the-light-itself/', { waitUntil: 'networkidle' });
  const root = page.locator('[data-light]');
  await expect(page.locator('h1')).toBeVisible();
  test.skip(!(await root.evaluate((el) => el.classList.contains('is-followed'))), 'no WebGL here: the page is a plain list');
  const says = page.locator('[data-says]');
  const to = (k: number) => root.evaluate((el, q) => scrollTo({ top: el.getBoundingClientRect().top + scrollY + ((el as HTMLElement).offsetHeight - innerHeight) * (q / 9.45), behavior: 'instant' }), k);
  for (const [k, words] of [[0, 'The sun, 2017'], [1.2, 'The moon, 2010'], [3.2, 'Fire, 2017'], [7.2, 'A window, 2017'], [9.3, 'Light, 2026'], [0, 'The sun, 2017']] as const) {
    await to(k);
    await expect(says).toHaveText(words);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('with less motion asked for, it is ten photographs one under the other', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/the-light-itself/');
  await expect(page.locator('[data-light]')).not.toHaveClass(/is-followed/);
  const tops = await page.locator('.light__photo').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  expect(tops).toHaveLength(10);
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  await page.context().close();
});
