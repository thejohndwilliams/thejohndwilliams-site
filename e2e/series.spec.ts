import { test, expect } from '@playwright/test';

// The two series on /photography/.
test('both series open and prove themselves on their own', async ({ page }) => {
  await page.goto('/photography/archive/');
  for (const id of ['two-lights', 'one-light']) {
    const piece = page.locator(`#${id} .piece`).first();
    await piece.scrollIntoViewIfNeeded();
    await piece.locator('.piece__hang').click();
    await expect(piece).toHaveClass(/is-open/);
    await piece.locator('.piece__share').focus();
    await page.keyboard.press('Enter');
    await expect(piece).toHaveClass(/is-lit/);
  }
});
