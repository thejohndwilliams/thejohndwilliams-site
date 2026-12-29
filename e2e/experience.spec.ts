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
    await page.mouse.move(5, 5);
    await expect(span).not.toHaveClass(/is-lit/);
  });

  test('on a wide screen every line starts on the middle of the page', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'one column on a phone');
    await page.goto('/work/');
    const left = (s: string) => page.locator(s).evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))]);
    const line = await left('.xp-item__line');
    expect(line).toHaveLength(1);
    expect(await left('.course:last-of-type')).toEqual(line);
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
