import { expect, test } from '@playwright/test';

test('the bar steps aside going down and comes back going up', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/work/');
  const top = () => page.locator('#site-header').evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  const by = async (dy: number) => {
    for (let i = 0; i < 6; i += 1) {
      await page.evaluate((d) => window.scrollBy({ top: d, behavior: 'instant' }), dy);
      await page.waitForTimeout(40);
    }
  };
  expect(await top()).toBeGreaterThan(40);
  await by(160);
  await expect.poll(top).toBeLessThanOrEqual(0);
  // Reaching it with the keyboard brings it back without scrolling.
  await page.locator('#site-header a').first().evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
  await expect.poll(top).toBeGreaterThan(40);
  await page.locator('#site-header a').first().blur();
  await expect.poll(top).toBeLessThanOrEqual(0);
  await by(-30);
  await expect.poll(top).toBeGreaterThan(40);
});

test('closing a photograph deep in the gallery returns to the same place, with the bar', async ({ page }) => {
  await page.goto('/photography/archive/');
  const tile = page.locator('.gallery-item').nth(24);
  await tile.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy({ top: 60, behavior: 'instant' }));
  await expect(page.locator('#site-header')).toHaveClass(/is-away/);
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => window.scrollY);
  await tile.click();
  await expect(page.locator('#lightbox')).toHaveClass(/active/, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(page.locator('#lightbox')).not.toHaveClass(/active/, { timeout: 10000 });
  // Straight back to the same place, not a flight down from the top.
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(4);
  await page.waitForTimeout(600);
  await expect(page.locator('#site-header')).not.toHaveClass(/is-away/);
  await expect
    .poll(() => page.locator('#site-header').evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeGreaterThan(0);
});

test('a shared link to one photograph closes onto that photograph', async ({ page }) => {
  await page.goto('/photography/archive/?photo=dscf0671');
  await expect(page.locator('#lightbox')).toHaveClass(/active/, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(page.locator('#lightbox')).not.toHaveClass(/active/, { timeout: 10000 });
  await expect(page.locator('.gallery-item[data-file="dscf0671"]')).toBeInViewport();
});

test('the bar stays put under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/work/');
  for (let i = 0; i < 5; i += 1) {
    await page.evaluate(() => window.scrollBy({ top: 200, behavior: 'instant' }));
    await page.waitForTimeout(40);
  }
  await expect(page.locator('#site-header')).not.toHaveClass(/is-away/);
});

test('Gallery returns to the photograph, however deep it hangs', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/photography/dscf1022/');
  await page.locator('.print__back').click();
  await page.waitForURL(/\/photography\/archive\/$/);
  const tile = page.locator('.gallery-item[data-file="dscf1022"]');
  await expect(tile).toBeFocused({ timeout: 5000 });
  await expect(tile).toBeInViewport({ ratio: 0.6 });
});

test('a photograph in a body of work returns to its place on that wall', async ({ page }) => {
  await page.goto('/photography/dscf0671/');
  await page.locator('.print__back').click();
  await expect(page).toHaveURL(/\/photography\/after-dark\/#dscf0671$/);
  await expect(page.locator('#dscf0671')).toBeInViewport({ ratio: 0.5 });
});

test('a carried photograph leaves nothing behind', async ({ page }) => {
  await page.goto('/photography/archive/');
  const link = page.locator('#one-light .piece__title').first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await page.waitForURL(/\/photography\/dscf/);
  await expect(page.locator('.print__body img').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => [
    document.querySelectorAll('[data-carried]').length,
    document.documentElement.classList.contains('is-carrying'),
  ])).toEqual([0, false]);
});

test('an open print keeps its light while the others step back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/photography/archive/');
  const wall = page.locator('#one-light');
  await wall.scrollIntoViewIfNeeded();
  await expect.poll(() => wall.locator('.wall-map i').first().evaluate((el) => getComputedStyle(el).getPropertyValue('--seen'))).toBe('1.00');
  const prints = wall.locator('.piece__print');
  await wall.locator('.piece__hang').first().click();
  await expect.poll(() => prints.nth(0).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  await expect.poll(() => prints.nth(1).evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.3);
});
