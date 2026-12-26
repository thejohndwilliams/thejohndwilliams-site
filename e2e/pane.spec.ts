import { test, expect } from '@playwright/test';

// The frosted pane on /beyond/ and the two series on /photography/.
test('a visitor chooses what stands behind the glass', async ({ page }) => {
  await page.goto('/beyond/');
  const pane = page.locator('[data-pane]');
  await pane.scrollIntoViewIfNeeded();
  const neon = pane.getByRole('button', { name: 'neon' });
  await neon.click();
  await expect(neon).toHaveAttribute('aria-pressed', 'true');
  await expect(pane.locator('[data-pane-photo]')).toHaveAttribute('src', /dsc-0378/);
  await expect(pane.getByRole('button', { name: 'violet' })).toHaveAttribute('aria-pressed', 'false');
});

test('without script the pane shows a photograph with a clear circle and no dead controls', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/beyond/');
  await expect(page.locator('[data-pane-photo]')).toBeAttached();
  await expect(page.locator('[data-pane-choice]')).toBeHidden();
  await context.close();
});

test('both series open and prove themselves on their own', async ({ page }) => {
  await page.goto('/photography/');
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
