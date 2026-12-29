import { test, expect } from '@playwright/test';

test.describe('Phase 3 surfaces', () => {
  test('eval dashboard shows answer-first KPIs and a keyboard heatmap', async ({ page }) => {
    await page.goto('/work/public-ledger/evals/');
    // Hidden until a run finishes; shown here to check it still works.
    await expect(page.locator('#scorecard')).toBeHidden();
    await expect(page.locator('#trace')).toBeHidden();
    await page.evaluate(() => document.querySelectorAll('#scorecard, #trace').forEach((el) => el.removeAttribute('hidden')));
    await expect(page.locator('#eval-scorecard')).toBeHidden();
    await page.locator('[data-scorecard]').click();
    await expect(page.locator('[data-kpi-pass]')).toHaveText('n/a');
    await expect(page.locator('[data-kpi-reg]')).toHaveText('n/a');
    await expect(page.locator('[data-kpi-run]')).toHaveText('none');
    const cell = page.locator('[data-heat-cell]').first();
    await cell.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-heat-read]')).toContainText('join');
    await page.locator('#trace [data-disclose]').click();
    await expect(page.locator('#eval-trace-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#eval-trace-panel')).toBeHidden();
  });

  test('photo rooms walk with arrows and return on Escape', async ({ page }) => {
    await page.goto('/photography/7r52326/');
    await page.keyboard.press('ArrowRight');
    await expect(page).not.toHaveURL(/7r52326/);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/photography\/black-sky\/#7r5\d+$/);
  });

  test('a photograph that stands alone returns to the archive on Escape', async ({ page }) => {
    await page.goto('/photography/img-6662-dunes/');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/photography\/archive\/?$/);
  });

  test('measured light cycles study photographs from the keyboard', async ({ page }) => {
    await page.goto('/measured-light/');
    await expect(page.locator('[data-ml-picks]')).toBeVisible();
    const first = page.locator('.ml-pick').first();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.ml-pick').nth(1)).toHaveAttribute('aria-pressed', 'true');
  });

  test('a photograph chosen before the first has drawn keeps its place', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/images/photography/gallery/*.webp', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/measured-light/', { waitUntil: 'commit' });
    await expect(page.locator('[data-ml-picks]')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.locator('[data-ml-instrument]').scrollIntoViewIfNeeded();
    release();
    await expect(page.locator('.ml-pick').nth(2)).toHaveAttribute('aria-pressed', 'true');
  });
});
