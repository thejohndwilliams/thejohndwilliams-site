import { expect, test } from '@playwright/test';

test('a name brings its photograph out of the field', async ({ page }) => {
  await page.goto('/beyond/');
  const field = page.locator('[data-field]');
  await field.scrollIntoViewIfNeeded();
  const name = field.getByRole('button', { name: 'chandelier' });
  await name.click();
  await expect(name).toHaveAttribute('aria-pressed', 'true');
  const photo = field.locator('.field__photo');
  await expect(photo).toHaveClass(/is-home/, { timeout: 15000 });
  await expect(photo).toHaveAttribute('src', /img-0132/);
  await expect(photo).toHaveAttribute('alt', /.{8,}/);
  await name.click();
  await expect(name).toHaveAttribute('aria-pressed', 'false');
  await expect(photo).not.toHaveClass(/is-home/);
});

test('reduced motion: the still, and the photograph itself', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/beyond/');
  const field = page.locator('[data-field]');
  await field.scrollIntoViewIfNeeded();
  await expect(field.locator('.field__still')).toBeVisible();
  await field.getByRole('button', { name: 'lanterns' }).click();
  await expect(field.locator('.field__photo')).toHaveClass(/is-home/, { timeout: 8000 });
  await expect(field.locator('canvas')).toHaveCount(0);
});
