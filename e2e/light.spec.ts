import { expect, test } from '@playwright/test';

// /the-light-itself/: scrolling opens each photograph around its light.
test('the photograph opens, closes, and the next one follows', async ({ page }) => {
  await page.goto('/the-light-itself/', { waitUntil: 'networkidle' });
  const root = page.locator('[data-light]');
  test.skip(!(await root.evaluate((el) => el.classList.contains('is-followed'))), 'no WebGL here: the page is a plain list');
  const first = page.locator('.light__photo').nth(0), second = page.locator('.light__photo').nth(1);
  const open = (l: typeof first) => l.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--open')));
  await expect(page.locator('.light__title')).toBeVisible();
  expect(await open(first)).toBe(0);
  const unit = await root.evaluate((el) => (el.offsetHeight - innerHeight) / (6 * 3.8 - 0.7));
  const to = (u: number) => page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), unit * u);
  await to(1.7);
  await expect.poll(() => open(first)).toBe(1);
  // The photograph in the dark and the photograph on the page are in one place.
  const at = await page.evaluate(() => { const c = document.querySelector('.light__dark')!.getBoundingClientRect(), s = document.querySelector('.light__stage')!.getBoundingClientRect(); return [c.top - s.top, c.height - s.height]; });
  expect(at).toEqual([0, 0]);
  await to(3.4);
  await expect.poll(() => open(first)).toBe(0);
  await to(3.8 + 1.7);
  await expect.poll(() => open(second)).toBe(1);
  expect(await open(first)).toBe(0);
});

test('with less motion asked for, it is six photographs one under the other', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/the-light-itself/');
  await expect(page.locator('[data-light]')).not.toHaveClass(/is-followed/);
  const tops = await page.locator('.light__photo').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  expect(tops).toHaveLength(6);
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  await page.context().close();
});
