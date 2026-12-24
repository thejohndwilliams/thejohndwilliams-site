// OLED black is the sole default. Primary chrome carries no display toggle.
import { test, expect } from '@playwright/test';

test.describe('OLED default, zero toggles', () => {
  test('home paints OLED black and has no theme toggle', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('button.theme-toggle')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'black');
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe('rgb(0, 0, 0)');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#000000');
  });

  test('OLED canvas survives a client navigation to about', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      (window as Window & { __clientNav?: string }).__clientNav = 'alive';
    });
    await page.locator('header a[href="/about/"]:visible').first().click();
    await expect(page).toHaveURL(/\/about\/?$/);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe('rgb(0, 0, 0)');
    await expect(page.locator('button.theme-toggle')).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as Window & { __clientNav?: string }).__clientNav),
    ).toBe('alive');
  });
});
