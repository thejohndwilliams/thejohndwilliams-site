// The opening of Home (2026-12-28): the photograph of the visitor's own minute
// comes up by its light, and the bodies of work roll through as the page moves.
import { test, expect, type Page } from '@playwright/test';

const at = (page: Page, h: number, m: number) => page.addInitScript(([hh, mm]) => { Date.prototype.getHours = () => hh; Date.prototype.getMinutes = () => mm; }, [h, m]);
const followed = (page: Page) => page.waitForFunction(() => document.querySelector('[data-stage]')?.matches('.is-followed, .is-plain')).then(() => page.locator('[data-stage]').evaluate((el) => el.classList.contains('is-followed')));

test('opens on the photograph of the hour, and fetches no other hour', async ({ page }) => {
  await at(page, 8, 0);
  const asked: string[] = [];
  page.on('request', (r) => { if (/\/images\/photography\/(hero|gallery|mid|portrait|thumb)\//.test(r.url())) asked.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('#hour')).toHaveText('7:48 am, Kyoto');
  await expect(page.locator('#hour')).toHaveAttribute('href', '/photography/dscf1192/');
  await expect.poll(() => page.locator('#hour-img').evaluate((el: HTMLImageElement) => el.currentSrc)).toContain('dscf1192');
  expect(asked[0]).toContain('dscf1192');
  expect(asked.filter((u) => u.includes('dscf1192'))).toHaveLength(1);
  for (const other of ['dscf0458', '7r51155', '7r51789', 'dscf1088', 'dscf0985']) expect(asked.join(' ')).not.toContain(other);
});

test('scrolling rolls the rooms through, and the menu stays', async ({ page }) => {
  await at(page, 23, 0);
  await page.goto('/');
  test.skip(!(await followed(page)), 'no graphics card here: the opening stands still');
  const stage = page.locator('[data-stage]');
  for (const [k, name] of [[0, '11:05 pm, Kyoto'], [1, 'After Dark'], [2, 'Black Sky'], [3, 'Noon, Saga'], [4, 'Elephant Ear'], [1, 'After Dark']] as const) {
    await stage.evaluate((el, q) => scrollTo({ top: (el as HTMLElement).offsetHeight * 0 + ((el as HTMLElement).offsetHeight - innerHeight) * (q / 4.5), behavior: 'instant' }), k + 0.2);
    await expect(page.locator('.stage__index .is-lit')).toHaveText(name);
    await expect(page.locator('.stage__index .is-lit')).toHaveCount(1);
    await expect(page.locator('#site-header')).not.toHaveClass(/is-away|scrolled/);
  }
  await expect(page.locator('[data-says]')).toHaveText('Tokyo and Kyoto, October 2025. 24 photographs.');
});

test('pointing at a name brings its photograph, and letting go gives it back', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'a phone has no pointer');
  await at(page, 23, 0);
  await page.goto('/');
  test.skip(!(await followed(page)), 'no graphics card here');
  await page.getByRole('link', { name: 'Noon, Saga' }).hover();
  await expect(page.locator('.stage__index .is-lit')).toHaveText('Noon, Saga');
  await page.mouse.move(700, 300);
  await expect(page.locator('.stage__index .is-lit')).toHaveText('11:05 pm, Kyoto');
});

test('a room already showing as the hour is not rolled through twice', async ({ page }) => {
  await at(page, 17, 43);
  await page.goto('/');
  test.skip(!(await followed(page)), 'no graphics card here');
  await expect(page.locator('#hour')).toHaveText('5:43 pm, Kyoto');
  expect(await page.locator('[data-stage]').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--n'))).toBe('3');
});

test('with less motion asked for it stands still, one screen tall', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  await expect(page.locator('[data-stage]')).toHaveClass(/is-plain/);
  await expect(page.locator('.stage__pic.is-first')).toHaveCSS('opacity', '1');
  expect(await page.locator('[data-stage]').evaluate((el) => (el as HTMLElement).offsetHeight - innerHeight)).toBeLessThan(2);
  await page.context().close();
});

test('without script the photograph shows and says its own minute', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/');
  await expect(page.locator('.stage__pic.is-first')).toHaveCSS('opacity', '1');
  await expect(page.locator('#hour')).toHaveText('1:35 pm, Texas');
  await expect(page.locator('.piece__light').first()).toHaveCSS('opacity', '0');
  await page.context().close();
});

test('the first photograph stands in when the hour cannot be fetched', async ({ page }) => {
  await at(page, 8, 0);
  await page.route(/dscf1192/, (r) => r.abort());
  await page.goto('/');
  await expect(page.locator('#hour')).toHaveText('1:35 pm, Texas');
  await expect.poll(() => page.locator('#hour-img').evaluate((el: HTMLImageElement) => el.currentSrc)).toContain('7r52326');
});

test('coming back to Home keeps the hour', async ({ page }) => {
  await at(page, 8, 0);
  await page.goto('/about/');
  await page.locator('header a[aria-label^="JW"]').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#hour')).toHaveText('7:48 am, Kyoto');
  await followed(page);
});
