import { test, expect } from '@playwright/test';

test.describe('Phase 3 surfaces', () => {
  test('eval dashboard shows answer-first KPIs and a keyboard heatmap', async ({ page }) => {
    await page.goto('/work/public-ledger/evals/');
    await expect(page.locator('[data-kpi-pass]')).toHaveText('n/a');
    await expect(page.locator('[data-kpi-reg]')).toHaveText('n/a');
    await expect(page.locator('[data-kpi-run]')).toHaveText('none');
    await expect(page.locator('#effort')).toContainText('Effort Curve (k = 1 / 2 / 3)');
    await expect(page.locator('[data-effort-label]')).toContainText('Illustrative seed figures');
    await expect(page.locator('[data-effort-k="1"]')).toBeVisible();
    await expect(page.locator('[data-effort-k="3"]')).toBeVisible();
    const cell = page.locator('[data-heat-cell]').first();
    await cell.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-heat-read]')).toContainText('join');
    await page.locator('[data-disclose]').click();
    await expect(page.locator('#eval-trace-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#eval-trace-panel')).toBeHidden();
  });

  test('photo rooms walk with arrows and return on Escape', async ({ page }) => {
    await page.goto('/photography/7r52326/');
    await page.keyboard.press('ArrowRight');
    await expect(page).not.toHaveURL(/7r52326/);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/photography\/?$/);
  });

  test('measured light cycles study photographs from the keyboard', async ({ page }) => {
    await page.goto('/measured-light/');
    await expect(page.locator('[data-ml-picks]')).toBeVisible();
    const first = page.locator('.ml-pick').first();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.ml-pick').nth(1)).toHaveAttribute('aria-pressed', 'true');
  });
});
