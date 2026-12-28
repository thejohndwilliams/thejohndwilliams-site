import { expect, test } from '@playwright/test';

// Press and hold a photograph: its light separates, then it returns.
const PRINT = '/photography/gv-3b61b429/';
const photo = '.print img[data-hold-light]';

test('holding a print lifts the light under the hand, and letting go returns it', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'the finger has its own test');
  await page.goto(PRINT);
  const says = page.locator('.print__says');
  await expect(says).toHaveText('Press and hold for its light');
  const box = (await page.locator(photo).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.55);
  await page.mouse.down();
  await expect(page.locator('.hold-veil')).toHaveCount(1);
  await expect(says).toHaveText(/^Zone VII, \d+% of the frame$/);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3, { steps: 4 });
  await expect(says).toHaveText(/^Zone IV, /);
  await page.mouse.up();
  await expect(page.locator('.hold-veil')).toHaveCount(0);
  await expect(says).toHaveText('Press and hold for its light');
});

test('the measured bar is the same control by keyboard, and keeps the arrows', async ({ page }) => {
  await page.goto(PRINT);
  const bar = page.getByRole('slider', { name: 'Light in this photograph' });
  await bar.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.hold-veil')).toHaveCount(1);
  await expect(bar).toHaveAttribute('aria-valuetext', /^Zone \w+, .+ of the frame$/);
  const first = await bar.getAttribute('aria-valuenow');
  await page.keyboard.press('ArrowLeft');
  await expect(bar).not.toHaveAttribute('aria-valuenow', first!);
  expect(page.url()).toContain(PRINT);
  await bar.blur();
  await expect(page.locator('.hold-veil')).toHaveCount(0);
});

test('the viewer answers a hold and stays open', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'covered by hand on a phone');
  await page.goto('/photography/');
  await page.locator('[data-lb-avif]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.locator('[data-lb-avif]').first().click();
  await expect(page.locator('#lightbox')).toHaveClass(/active/);
  await page.waitForTimeout(900);
  const box = (await page.locator('#lightbox-img').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator('#lightbox .hold-veil')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator('#lightbox .hold-veil')).toHaveCount(0);
  await expect(page.locator('#lightbox')).toHaveClass(/active/);
});
