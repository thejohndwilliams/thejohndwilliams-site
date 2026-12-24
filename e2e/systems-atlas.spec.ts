import { test, expect } from '@playwright/test';

test.describe('Systems atlas', () => {
  test('paints a canvas, steps from the keyboard, and updates telemetry', async ({ page }) => {
    await page.goto('/beyond/systems-atlas/');
    await expect(page.locator('h1')).toHaveText('Systems atlas');
    const canvas = page.locator('[data-atlas-canvas]');
    await expect(canvas).toBeVisible();
    await expect.poll(async () => canvas.evaluate((el) => (el as HTMLCanvasElement).width)).toBeGreaterThan(100);

    const painted = await canvas.evaluate((node) => {
      const el = node as HTMLCanvasElement;
      const ctx = el.getContext('2d');
      if (!ctx) return 0;
      const data = ctx.getImageData(0, 0, el.width, el.height).data;
      let ink = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] + data[i + 1] + data[i + 2] > 24) ink += 1;
      }
      return ink;
    });
    expect(painted).toBeGreaterThan(10);

    await page.locator('[data-atlas-run]').click();
    await canvas.focus();
    const before = await page.locator('[data-atlas-tick]').textContent();
    await page.keyboard.press('Space');
    await expect(page.locator('[data-atlas-tick]')).not.toHaveText(before ?? '');
    await page.keyboard.press('2');
    await expect(page.locator('[data-atlas-gate]')).toHaveText('02');
    await page.locator('[data-atlas-range]').fill('70');
    await expect(page.locator('[data-atlas-threshold]')).toHaveText('0.70');
  });

  test('reduced motion holds a stepped field', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/beyond/systems-atlas/');
    await expect(page.locator('[data-systems-atlas]')).toHaveAttribute('data-atlas-tier', 'still');
    const tick = await page.locator('[data-atlas-tick]').textContent();
    await page.waitForTimeout(400);
    await expect(page.locator('[data-atlas-tick]')).toHaveText(tick ?? '');
    await page.locator('[data-atlas-canvas]').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('[data-atlas-tick]')).not.toHaveText(tick ?? '');
  });

  test('Beyond index links the study', async ({ page }) => {
    await page.goto('/beyond/');
    await page.locator('a[href="/beyond/systems-atlas/"]').first().click();
    await expect(page).toHaveURL(/\/beyond\/systems-atlas\/?$/);
  });
});
