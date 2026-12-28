import { expect, test } from '@playwright/test';

const centre = (i: number) => `document.querySelectorAll('[data-body] [data-row]')[${i}].scrollIntoView({ block: 'center', behavior: 'instant' })`;

test('the room takes its color, and the hours their mark, from the photograph in it', async ({ page }) => {
  await page.goto('/photography/after-dark/');
  await page.evaluate(centre(0));
  const ground = page.locator('[data-ground]');
  await expect(ground).toHaveClass(/is-lit/);
  const color = () => ground.locator('.is-on').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--light'));
  const first = await color();
  expect(first).toMatch(/^rgb\(/);
  await page.evaluate(centre(6));
  await expect.poll(color).not.toBe(first);
  const files = await page.locator('[data-body] [data-row]').nth(6).getAttribute('data-row');
  await expect.poll(() => page.locator('[data-hours] .is-now').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.file).join(' '))).toBe(files);
});

test('the arrow keys walk from one photograph to the next', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/photography/noon-saga/');
  const rows = page.locator('[data-body] [data-row]');
  const middle = (i: number) => rows.nth(i).evaluate((el) => { const b = el.getBoundingClientRect(); return b.top < innerHeight / 2 && b.bottom > innerHeight / 2; });
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => middle(0)).toBe(true);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => middle(1)).toBe(true);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => middle(0)).toBe(true);
});

test('the recorded sky becomes the printed one', async ({ page }) => {
  await page.goto('/photography/black-sky/');
  const proof = page.locator('[data-sky-proof]');
  await expect(proof).toHaveClass(/is-live/);
  const at = async (share: number) => {
    await proof.evaluate((el, s) => scrollTo({ top: el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * s, behavior: 'instant' }), share);
    return () => proof.locator('.sky-proof__printed').evaluate((el) => Number(getComputedStyle(el).opacity));
  };
  await expect.poll(await at(0.05)).toBe(0);
  await expect.poll(await at(0.95)).toBe(1);
});

test('under reduced motion both skies are simply there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/photography/black-sky/');
  await expect(page.locator('[data-sky-proof]')).not.toHaveClass(/is-live/);
  await expect(page.locator('[data-sky-proof] figure')).toHaveCount(2);
  await expect(page.locator('.sky-proof__printed')).toHaveCSS('opacity', '1');
});

test('a door opens onto its body of work, and leads on to the next', async ({ page }) => {
  await page.goto('/photography/');
  await page.locator('.is-door a').first().click();
  await expect(page).toHaveURL(/\/photography\/black-sky\/$/);
  await expect(page.locator('h1')).toHaveText('Black Sky');
  await expect(page.locator('.body-next a')).toHaveAttribute('href', '/photography/after-dark/');
});
