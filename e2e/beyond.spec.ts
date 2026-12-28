import { expect, test } from '@playwright/test';

// /beyond/ is one photograph and five names.
test('pointing at a name brings its photograph, and the hand can cross to it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a pointer');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/beyond/');
  const shown = (sel: string) => page.locator(sel).evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(await shown('.ways__rest')).toBe(1);
  await page.locator('[data-way="depth"] .way__name').hover();
  await expect.poll(() => shown('[data-way="depth"] .way__plate')).toBe(1);
  await expect.poll(() => shown('.ways__rest')).toBe(0);
  // Out of the name, over the wall between, onto the photograph.
  await page.mouse.move(420, 500, { steps: 5 });
  await page.mouse.move(900, 300, { steps: 5 });
  await expect(page.locator('[data-way="depth"]')).toHaveClass(/is-on/);
  await page.mouse.click(900, 300);
  await expect(page).toHaveURL(/\/beyond\/depth\/?$/);
});

test('the keyboard reaches every name, and leaving brings the first photograph back', async ({ page, isMobile, browserName }) => {
  test.skip(isMobile || browserName === 'webkit', 'Tab reaches links');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/beyond/');
  const links = page.locator('.way__link');
  for (let i = 0; i < 5; i += 1) {
    await links.nth(i).focus();
    await expect(page.locator('[data-way]').nth(i)).toHaveClass(/is-on/);
  }
  await page.keyboard.press('Tab');
  await expect(page.locator('.way.is-on')).toHaveCount(0);
});

test('the page is one screen, whole photographs, at every desk size', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a desk');
  for (const [width, height] of [[1024, 700], [1440, 900], [2560, 1300], [3061, 1779]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/beyond/');
    const got = await page.evaluate(() => {
      const wall = document.querySelector('.ways')!.getBoundingClientRect();
      const names = document.querySelector('.ways__list')!.getBoundingClientRect();
      const word = Math.max(...[...document.querySelectorAll('.way__name')].map((el) => el.getBoundingClientRect().right));
      const plates = [...document.querySelectorAll<HTMLElement>('.ways__rest, .way__plate')].map((el) => {
        const box = el.getBoundingClientRect();
        const img = el.querySelector('img')!;
        const r = img.getBoundingClientRect();
        return { left: box.left, bottom: box.bottom, off: Math.abs(r.width / r.height - Number(img.getAttribute('width')) / Number(img.getAttribute('height'))) };
      });
      return { bottom: wall.bottom, names: names.bottom, word, plates, over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(got.over).toBeLessThanOrEqual(0);
    expect(got.bottom, `${width}`).toBeLessThanOrEqual(height + 1);
    expect(got.names, `${width}`).toBeLessThanOrEqual(height + 1);
    for (const plate of got.plates) {
      expect(plate.left, `${width}`).toBeGreaterThan(got.word);
      expect(plate.bottom, `${width}`).toBeLessThanOrEqual(height + 1);
      expect(plate.off).toBeLessThan(0.02);
    }
  }
});

test('on a phone every photograph hangs in the open with its name', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone');
  await page.goto('/beyond/');
  for (const id of ['light', 'depth', 'surface', 'texture', 'systems']) {
    const way = page.locator(`[data-way="${id}"]`);
    await way.scrollIntoViewIfNeeded();
    await expect(way.locator('img')).toBeVisible();
    const [photo, name] = [await way.locator('img').boundingBox(), await way.locator('.way__name').boundingBox()];
    expect(photo!.y + photo!.height).toBeLessThanOrEqual(name!.y);
  }
});
