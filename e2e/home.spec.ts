// Home, 2026-12-26: the opening lifts once, a print opens in place, its share
// of light proves itself, and the archive reads from the keyboard.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Darkest to lightest, as measured (scripts/build-zone-data.mjs).
const measured = (JSON.parse(readFileSync('src/data/zones.json', 'utf8')) as { photos: { file: string }[] }).photos;

test('the frost opens and is gone, and does not return on a later visit', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hero-frost')).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator('#hero-img')).toBeVisible();
  await page.goto('/about/');
  await page.locator('header a[aria-label^="JW"]').click();
  await expect(page).toHaveURL(/\/$/);
});

test('reduced motion: no frost, every figure finished', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.hero-frost')).toHaveCount(0);
  await expect(page.locator('.names__item')).toHaveCount(6);
  await expect(page.locator('.piece__light').first()).toHaveCSS('opacity', '0');
  await context.close();
});

test('no script: the photograph is uncovered and the page reads', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  // Both stills are worn away by CSS alone.
  await expect.poll(() => page.locator('.hero-frost__still.is-near').evaluate((el) => el.getAnimations().every((a) => a.playState === 'finished')), { timeout: 9000 }).toBe(true);
  expect(await page.locator('.hero-frost__still.is-near').evaluate((el) => getComputedStyle(el).getPropertyValue('--clear').trim())).toBe('156%');
  await expect(page.locator('.piece__light').first()).toHaveCSS('opacity', '0');
  await context.close();
});

test('a print opens in place and its light can be asked for', async ({ page }) => {
  await page.goto('/');
  const piece = page.locator('.piece').nth(1);
  await piece.scrollIntoViewIfNeeded();
  const hang = piece.locator('.piece__hang');
  await hang.focus();
  await page.keyboard.press('Enter');
  await expect(hang).toHaveAttribute('aria-expanded', 'true');
  await expect(piece.locator('.piece__note')).not.toHaveAttribute('inert', '');
  await page.keyboard.press('Enter');
  await expect(hang).toHaveAttribute('aria-expanded', 'false');
  const share = piece.locator('.piece__share');
  await share.focus();
  await page.keyboard.press('Enter');
  await expect(share).toHaveAttribute('aria-pressed', 'true');
  await expect(piece).toHaveClass(/is-lit/);
});

test('the archive reads from the keyboard', async ({ page }) => {
  await page.goto('/');
  const hand = page.locator('[data-hand]');
  await hand.focus();
  await page.keyboard.press('Home');
  await expect(hand).toHaveAttribute('aria-valuenow', '1');
  await page.keyboard.press('ArrowRight');
  await expect(hand).toHaveAttribute('aria-valuenow', '2');
  await expect(page.locator('[data-plate]')).toHaveAttribute('href', `/photography/${measured[1].file}/`);
  await page.keyboard.press('End');
  await expect(hand).toHaveAttribute('aria-valuenow', String(measured.length));
});

test('the work is six names and one figure, and the last one chosen stays', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone reads all six in the open');
  await page.goto('/');
  const items = page.locator('.names__item');
  // Put the list mid-screen and let the page come to rest: a name that slides
  // under a still hand is chosen too, as it should be.
  await items.nth(3).evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight / 2, behavior: 'instant' }));
  await page.waitForFunction(() => new Promise((done) => { const y = scrollY; setTimeout(() => done(scrollY === y), 400); }));
  await expect(items.nth(0)).toHaveClass(/is-on/);
  await items.nth(3).locator('.way__name').hover();
  await expect(items.nth(3)).toHaveClass(/is-on/);
  await expect(page.locator('.names__item.is-on')).toHaveCount(1);
  await page.mouse.move(4, 4);
  await expect(items.nth(3)).toHaveClass(/is-on/);
  await items.nth(5).locator('a').first().focus();
  await expect(items.nth(5)).toHaveClass(/is-on/);
});

test('the photograph starts exactly at the top edge, at any width', async ({ page }) => {
  // A fraction shows as a dark hair above it, and turns the hour change into
  // the page's largest paint, seconds late.
  for (const width of [390, 700, 820, 1024, 1350, 1700]) {
    await page.setViewportSize({ width, height: 940 });
    await page.goto('/');
    await expect.poll(() => page.locator('[data-home]').evaluate((el) => el.getBoundingClientRect().top), { message: String(width) }).toBe(0);
    expect(await page.locator('#site-header').evaluate((el) => el.getBoundingClientRect().height % 1), String(width)).toBe(0);
  }
});
