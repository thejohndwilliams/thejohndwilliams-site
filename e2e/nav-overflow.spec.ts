// Tablet lock (2026-12-06). At 768px the desktop nav (gap-8 plus Contact)
// made documentElement.scrollWidth 809. Phone and laptop widths were already
// inside the viewport. This pins scrollWidth to the window on the core pages
// and checks that Photography, Work, Beyond, About, and Contact stay on screen,
// either in the desktop row or in the mobile icon row.
import { test, expect, type Page } from '@playwright/test';

const PAGES = ['/', '/work/', '/about/', '/photography/', '/beyond/'] as const;
const WIDTHS = [390, 768, 820, 1024, 1440] as const;
const NAV = ['Photography', 'Work', 'Beyond', 'About', 'Contact'] as const;

async function navLinkInView(page: Page, name: string, width: number) {
  const link = page.locator('#site-header').getByRole('link', { name, exact: true });
  await expect(link, `${name} is not reachable in the header`).toBeVisible();
  const box = await link.boundingBox();
  expect(box, `${name} has no box`).not.toBeNull();
  expect(box!.x, `${name} starts off the left edge`).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width, `${name} extends past the viewport`).toBeLessThanOrEqual(width + 1);
}

for (const width of WIDTHS) {
  test.describe(`nav fits at ${width}px`, () => {
    test.use({ viewport: { width, height: width <= 390 ? 844 : 900 } });

    for (const path of PAGES) {
      test(`${path} has no sideways scroll and keeps nav reachable`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        const delta = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(delta, `${path} at ${width}px scrolls sideways by ${delta}px`).toBeLessThanOrEqual(0);
        for (const name of NAV) {
          await navLinkInView(page, name, width);
        }
      });
    }
  });
}
