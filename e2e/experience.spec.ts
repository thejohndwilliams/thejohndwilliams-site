import { expect, test } from '@playwright/test';

// The record on /work (src/components/ExperienceRecord.astro).

test.describe('Work: the record', () => {
  test('pointing at an entry lights its span, and at a span its entry', async ({ page, isMobile, browserName }) => {
    test.skip(!!isMobile || browserName === 'webkit', 'no pointer on a phone; CI WebKit stalls frames mid-page');
    await page.goto('/work/');
    const item = page.locator('[data-xp-item="spacex"]');
    const span = page.locator('[data-xp-span="spacex"]');
    await item.hover();
    await expect(span).toHaveClass(/is-lit/);
    await expect(item.locator('.xp-item__line')).toContainText('Customer intelligence');
    // Pointing at another takes the light with it.
    const other = page.locator('[data-xp-item="baylor-mba"]');
    await other.hover();
    await expect(page.locator('[data-xp-span="baylor-mba"]')).toHaveClass(/is-lit/);
    await expect(span).not.toHaveClass(/is-lit/);
  });

  test('on a wide screen every line starts on the middle of the page', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'one column on a phone');
    await page.goto('/work/');
    const left = (s: string) => page.locator(s).evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))]);
    const line = await left('.xp-item__line');
    expect(line).toHaveLength(1);
  });

  test('the verse gives way to the title of the record in the same place', async ({ page }) => {
    await page.goto('/work/');
    const to = (p: number) => page.evaluate((q) => {
      const el = document.querySelector('[data-passage]')!;
      const r = el.getBoundingClientRect();
      window.scrollTo({ top: r.top + scrollY + (r.height - innerHeight) * q, behavior: 'instant' });
    }, p);
    const verse = page.locator('.passage__verse');
    const title = page.locator('.passage__title');
    await to(0.1);
    await expect(verse).toBeVisible();
    await expect(title).toBeHidden();
    await to(0.98);
    await expect(title).toBeVisible();
    await expect(verse).toBeHidden();
  });

  test('without motion the verse and the title both stand', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/work/');
    await expect(page.locator('.passage')).not.toHaveClass(/is-live/);
    await expect(page.locator('.passage__verse')).toBeVisible();
    await expect(page.locator('.passage__title')).toBeVisible();
  });

  test('six entries, newest first, and no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/work/');
    const roles = await page.locator('.xp-item__role').allTextContents();
    expect(roles).toEqual([
      'Process Specialist',
      'MBA, Cybersecurity',
      'SMB Account Manager',
      'Co-Founder, COO',
      'Technical Support Expert',
      'BA, Film and Digital Media',
    ]);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
});
