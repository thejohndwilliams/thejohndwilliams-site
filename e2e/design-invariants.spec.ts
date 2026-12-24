import { test, expect } from '@playwright/test';

const CHROME = ['/', '/work/', '/photography/', '/about/', '/beyond/'] as const;

test.describe('Design-system invariants', () => {
  for (const path of CHROME) {
    test(`${path} keeps OLED chrome, one Contact CTA, and no theme toggle`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('button.theme-toggle, [data-theme-toggle], #theme-toggle')).toHaveCount(0);
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bg).toBe('rgb(0, 0, 0)');
      const header = page.locator('#site-header');
      await expect(header.locator('a[href="mailto:jndwcreative@gmail.com"]:visible')).toHaveCount(1);
      await expect(header.getByRole('link', { name: /resume|résumé/i })).toHaveCount(0);
      const text = (await page.locator('body').innerText()).toLowerCase();
      expect(text).not.toContain('satellite communications');
      expect(text).not.toContain('incident command');
      expect(text).not.toContain('enterprise operations');
      expect(await page.locator('body').innerText()).not.toContain('\u2014');
    });
  }

  test('photography and measured light heroes keep explicit dimensions and full opacity', async ({ page }) => {
    for (const path of ['/photography/', '/measured-light/']) {
      await page.goto(path);
      const hero = page.locator('[data-hero-under] img, .ml-hero__img, .beyond-banner__img').first();
      await expect(hero).toBeVisible();
      await expect(hero).toHaveAttribute('width', /\d+/);
      await expect(hero).toHaveAttribute('height', /\d+/);
      const opacity = await hero.evaluate((el) => Number(getComputedStyle(el).opacity));
      expect(opacity).toBeGreaterThan(0.99);
    }
  });
});
