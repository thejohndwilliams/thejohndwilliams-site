import { test, expect } from '@playwright/test';

// iPhone Duo (owner order 2026-11-24). Closed it is 466 x 678 points,
// 678 x 466 held sideways; open it is 951 x 669, 669 x 951 upright.
// Every hero title must clear the header, and no page may scroll sideways.
const POSES: Array<[string, number, number]> = [
  ['closed', 466, 678],
  ['closed, sideways', 678, 466],
  ['open', 951, 669],
  ['open, upright', 669, 951],
];
const PAGES = ['/', '/work/', '/work/signal-triage/', '/work/enforcement-gates/', '/work/verification-gate/', '/work/figure-proof/', '/measured-light/', '/work/agent-governance/', '/about/', '/photography/', '/beyond/', '/beyond/depth/', '/beyond/surface/', '/beyond/texture/'];

for (const [pose, width, height] of POSES) {
  test.describe(`iPhone Duo ${pose} (${width}x${height})`, () => {
    test.use({ viewport: { width, height } });
    for (const path of PAGES) {
      test(`${path}: title clears the header, no sideways scroll`, async ({ page }) => {
        await page.goto(path);
        const h1 = page.locator('h1').first();
        await expect(h1).toBeVisible();
        const headerBottom = await page.locator('#site-header').evaluate((el) => el.getBoundingClientRect().bottom);
        const h1Top = await h1.evaluate((el) => el.getBoundingClientRect().top);
        if (path === '/') {
          // On Home the name stands in the bar's own row, clear of the menu, or below it.
          const nameRight = await h1.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; });
          const menuLeft = await page.locator('#site-header li, #site-header .m-nav-item').evaluateAll((els) => Math.min(...els.filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().left)));
          expect(h1Top >= headerBottom || nameRight < menuLeft, 'the name is clear of the menu').toBe(true);
        } else expect(h1Top, `${path} h1 top vs header bottom`).toBeGreaterThanOrEqual(headerBottom);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over, `${path} overflow`).toBeLessThanOrEqual(0);
      });
    }
  });
}
