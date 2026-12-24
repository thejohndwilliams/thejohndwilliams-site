import { test, expect } from '@playwright/test';

test.describe('phase 2 motion and dither', () => {
  test('reduced motion shows reveal content immediately', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const opacity = await page.locator('.reveal').first().evaluate((el) => getComputedStyle(el).opacity);
    expect(opacity).toBe('1');
  });

  test('beyond and measured-light carry dither seams, heroes stay clean', async ({ page }) => {
    await page.goto('/beyond/');
    await expect(page.locator('body')).toHaveClass(/page-beyond/);
    const bannerBefore = await page.locator('.beyond-banner').evaluate((el) => getComputedStyle(el, '::before').content);
    expect(bannerBefore === 'none' || bannerBefore === '').toBeTruthy();
    const sectionBefore = await page.locator('.beyond-section').first().evaluate((el) => {
      const style = getComputedStyle(el, '::before');
      return { content: style.content, opacity: style.opacity, pointer: style.pointerEvents };
    });
    expect(sectionBefore.content).not.toBe('none');
    expect(Number(sectionBefore.opacity)).toBeLessThan(0.08);
    expect(sectionBefore.pointer).toBe('none');

    await page.goto('/measured-light/');
    await expect(page.locator('body')).toHaveClass(/page-measured-light/);
    const heroBefore = await page.locator('.ml-hero').evaluate((el) => getComputedStyle(el, '::before').content);
    expect(heroBefore === 'none' || heroBefore === '').toBeTruthy();
    const blockBefore = await page.locator('.ml-block').first().evaluate((el) => getComputedStyle(el, '::before').opacity);
    expect(Number(blockBefore)).toBeLessThan(0.08);
  });

  test('dither stands down under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/beyond/');
    const content = await page.locator('.beyond-section').first().evaluate((el) => getComputedStyle(el, '::before').content);
    expect(content === 'none' || content === '').toBeTruthy();
  });

  test('client navigation re-inits reveals without leaving content hidden', async ({ page }) => {
    await page.goto('/');
    await page.locator('header a[href="/about/"]:visible').first().click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await page.waitForTimeout(400);
    const hidden = await page.locator('.reveal:not(.visible)').count();
    const total = await page.locator('.reveal').count();
    expect(total).toBeGreaterThan(0);
    expect(hidden).toBeLessThan(total);
  });
});
