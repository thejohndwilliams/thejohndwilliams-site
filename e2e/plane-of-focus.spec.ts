// /plane-of-focus/. Widths 390, 768, and 1440. The distance chips must
// stay readable (no overlap, 44px targets). The live region speaks on
// commit, not on every slider tick. Reduced motion still updates the
// picture, with no animation.
import { test, expect, type Page } from '@playwright/test';
import { compute, formatDistance } from '../src/utils/dof';
import { aimFor } from '../src/utils/dof-hit';

const WIDTHS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'ipad', width: 768, height: 1024 },
  { name: 'laptop', width: 1440, height: 900 },
] as const;

const initial = compute(50, 2, 4000, 'full-frame');

async function ready(page: Page) {
  await page.goto('/plane-of-focus/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Focus at the Glass, 1.5 m' })).toBeVisible();
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
  return a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
}

for (const vp of WIDTHS) {
  test.describe(`plane of focus at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('header, study, chips, and labels', async ({ page }) => {
      await ready(page);
      await expect(page.getByRole('heading', { name: 'The plane of focus' })).toBeVisible();
      await expect(page.locator('#scene')).toBeVisible();
      await expect(page.locator('[data-pof]')).toBeVisible();
      await expect(page.locator('[data-placeholder="header-photo"]')).toBeVisible();
      await expect(page.locator('[data-copy="placeholder"]')).toContainText('For John or Steward to replace.');

      const stage = await page.locator('[data-pof]').boundingBox();
      expect(stage).toBeTruthy();
      expect(stage!.width).toBeLessThan(vp.width - 16);

      const canvas = await page.locator('#scene').boundingBox();
      expect(canvas).toBeTruthy();
      expect(canvas!.width / canvas!.height).toBeGreaterThan(1.45);
      expect(canvas!.width / canvas!.height).toBeLessThan(1.55);

      const overflow = await page.evaluate(() => {
        const d = document.documentElement;
        const doc = Math.max(d.scrollWidth - d.clientWidth, document.body.scrollWidth - d.clientWidth);
        const vw = d.clientWidth;
        const col = document.querySelector('.pof-col')?.getBoundingClientRect();
        const wide = [...document.querySelectorAll('.pof-col *')]
          .filter((el) => el.getBoundingClientRect().width > vw + 1)
          .map((el) => `${el.tagName}.${(el.className || '').toString().slice(0, 40)}`)
          .slice(0, 6);
        return { doc, col: col ? col.width : 0, wide };
      });
      expect(overflow.col).toBeLessThanOrEqual(vp.width);
      expect(overflow.wide, overflow.wide.join(', ')).toEqual([]);
      // 390 and 1440: the document itself does not scroll sideways.
      // At exactly 768 the shared desktop nav (md:flex) already overflows on
      // home, photography, and about. That is the header, not this column.
      if (vp.width !== 768) expect(overflow.doc).toBeLessThanOrEqual(0);

      await expect(page.locator('#outNear')).toHaveText(formatDistance(initial.near_mm));
      await expect(page.locator('#outFocus')).toHaveText(formatDistance(initial.focus_mm));
      await expect(page.getByRole('slider', { name: 'Aperture' })).toBeVisible();
      await expect(page.getByRole('slider', { name: 'Focal length' })).toBeVisible();
      await expect(page.getByRole('slider', { name: 'Subject distance' })).toBeVisible();

      const labelColor = await page.locator('.pof-readout dt').first().evaluate((el) => getComputedStyle(el).color);
      expect(labelColor.replace(/\s/g, '')).toBe('rgb(140,140,140)');

      for (const id of ['aperture', 'focal', 'distance']) {
        const h = await page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().height);
        expect(h, id).toBeGreaterThanOrEqual(44);
      }
      const resetH = await page.locator('#reset').evaluate((el) => el.getBoundingClientRect().height);
      expect(resetH).toBeGreaterThanOrEqual(44);
      const sensorH = await page.locator('.pof-sensors label').evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().height),
      );
      expect(sensorH.every((h) => h >= 44)).toBe(true);

      const chips = await page.locator('.pof-chip').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent || '').trim(), x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
      expect(chips.length).toBe(7);
      for (let i = 0; i < chips.length; i++) {
        expect(chips[i].h, chips[i].text).toBeGreaterThanOrEqual(44);
        expect(chips[i].w, chips[i].text).toBeGreaterThanOrEqual(44);
        expect(chips[i].text.length).toBeGreaterThan(0);
        expect(chips[i].x).toBeGreaterThanOrEqual(-1);
        expect(chips[i].x + chips[i].w).toBeLessThanOrEqual(vp.width + 1);
        for (let j = i + 1; j < chips.length; j++) {
          expect(overlaps(chips[i], chips[j]), `${chips[i].text} overlaps ${chips[j].text}`).toBe(false);
        }
      }

      const resetClass = await page.locator('#reset').getAttribute('class');
      expect(resetClass || '').not.toContain('btn-primary');
      expect(await page.evaluate(() => Object.prototype.hasOwnProperty.call(window, '__dof'))).toBe(false);
      expect(await page.locator('#scene').getAttribute('tabindex')).toBeNull();
      const labelSize = await page.locator('.pof-readout dt').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(labelSize).toBeGreaterThanOrEqual(12);
      const chipBorder = await page.locator('.pof-chip').first().evaluate((el) => getComputedStyle(el).borderTopWidth);
      expect(parseFloat(chipBorder)).toBeGreaterThan(0);
      await expect(page.getByRole('button', { name: 'Hyperfocal' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'The circle of confusion' })).toBeVisible();
      await expect(page.locator('#photoFocus')).toBeVisible();
      await expect(page.locator('#cocCurveLine')).toBeVisible();

      const focusBefore = await page.locator('#outFocus').innerText();
      await page.locator('#aperture').evaluate((el) => {
        const input = el as HTMLInputElement;
        input.value = '70';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await expect(page.locator('#outFocus')).toHaveText(focusBefore);
    });
  });
}

test('live region fires on commit, not on each tick', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  const live = page.locator('#live');
  await expect(live).toHaveText('');
  await page.locator('#aperture').evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = '40';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.value = '55';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(live).toHaveText('');
  await expect(page.locator('#valAperture')).not.toHaveText('f/2');
  const immediate = await page.locator('#aperture').evaluate((el) => {
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return document.getElementById('live')?.textContent ?? '';
  });
  expect(immediate).toBe('');
  // Read from the page clock. A locator poll measures wall time, and the
  // blur paint scheduled by the ticks above can occupy the main thread
  // longer than the debounce, so the announcement looks missing.
  const announced = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        window.setTimeout(() => {
          resolve(document.getElementById('live')?.textContent ?? '');
        }, 700);
      }),
  );
  expect(announced).toContain('Near');
  expect(announced).toContain('far');
  await expect(page.locator('#outFocus')).toHaveText(formatDistance(4000));
});

test('clicks land on the glass and on the trees, and a chip does not drift', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  const clickLayer = async (id: string, focal: number) => {
    const size = await page.locator('#scene').evaluate((canvas: HTMLCanvasElement) => ({
      w: canvas.width,
      h: canvas.height,
    }));
    const aim = aimFor(id, focal, 36, 24, size.w, size.h);
    const box = await page.locator('#scene').boundingBox();
    if (!box) throw new Error('missing canvas');
    await page.locator('#scene').click({ position: { x: aim.x * box.width, y: aim.y * box.height } });
  };
  await clickLayer('glass', 50);
  await expect(page.locator('#outFocus')).toHaveText('1.500 m');

  await page.locator('#focal').evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = '24';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await clickLayer('trees', 24);
  await expect(page.locator('#outFocus')).toHaveText('18.00 m');

  await page.locator('#aperture').evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = '40';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#outFocus')).toHaveText('18.00 m');
});

test('no-js shows stills and hides the live controls', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/plane-of-focus/');
    await expect(page.locator('#pofLive')).toBeHidden();
    await expect(page.locator('#pofPhotoLive')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Tap the photograph' })).toHaveCount(0);
    await expect(page.locator('#scene')).toBeHidden();
    await expect(page.locator('#photoFocus')).toBeHidden();
    await expect(page.locator('.pof-noscript img')).toHaveCount(2);
    await expect(page.getByRole('img', { name: 'A chandelier suspended in darkness' })).toBeVisible();
    await expect(page.getByText('The drawing is not a photograph of a real place or person.')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('a distance chip and reset update the readouts', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await ready(page);
  await page.getByRole('button', { name: 'Focus at the Hills, 50 m' }).click();
  await expect(page.locator('#outFocus')).toHaveText(formatDistance(50000));
  await expect(page.locator('#live')).toContainText('50');
  await page.locator('#reset').click();
  await expect(page.locator('#outFocus')).toHaveText(formatDistance(initial.focus_mm));
  await expect(page.locator('#valAperture')).toHaveText('f/2');
  await expect(page.locator('#live')).toContainText('f/2');
});

test('focus ring matches the cream outline', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  await page.locator('#aperture').focus();
  const slider = await page.locator('#aperture').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { style: cs.outlineStyle, color: cs.outlineColor.replace(/\s/g, '') };
  });
  expect(slider.style).toBe('solid');
  expect(slider.color.replace(/\s/g, '')).toBe('rgb(244,234,222)');
      const width = await page.locator('#aperture').evaluate((el) => getComputedStyle(el).outlineWidth);
      expect(width).toBe('3px');

  await page.getByRole('button', { name: 'Focus at the Glass, 1.5 m' }).focus();
  const chip = await page.getByRole('button', { name: 'Focus at the Glass, 1.5 m' }).evaluate((el) => {
    const cs = getComputedStyle(el);
    return { style: cs.outlineStyle, color: cs.outlineColor.replace(/\s/g, '') };
  });
  expect(chip.style).toBe('solid');
  expect(chip.color).toContain('244,234,222');

  await page.locator('input[value="aps-c"]').focus();
  const radio = await page.locator('input[value="aps-c"]').evaluate((el) => {
    const label = el.closest('label');
    if (!label) return { style: 'none', color: '' };
    const cs = getComputedStyle(label);
    return { style: cs.outlineStyle, color: cs.outlineColor.replace(/\s/g, '') };
  });
  expect(radio.style).toBe('solid');
  expect(radio.color).toContain('244,234,222');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });

  test('the picture and the numbers update with no animation', async ({ page }) => {
    await ready(page);
    const motion = await page.locator('#reset').evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        transition: cs.transitionDuration.split(',')[0].trim(),
        animation: cs.animationDuration.split(',')[0].trim(),
        name: cs.animationName,
      };
    });
    expect(['0s', '0.01ms']).toContain(motion.transition);
    expect(['0s', '0.01ms']).toContain(motion.animation);
    expect(motion.name === 'none' || motion.animation === '0s' || motion.animation === '0.01ms').toBe(true);

    const before = await page.locator('#scene').screenshot();
    const nearBefore = await page.locator('#outNear').innerText();
    await page.locator('#distance').evaluate((el) => {
      const input = el as HTMLInputElement;
      input.value = '80';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#outNear')).not.toHaveText(nearBefore);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))));
    const after = await page.locator('#scene').screenshot();
    expect(Buffer.compare(before, after)).not.toBe(0);
  });
});

test('a missing canvas blur filter shows a notice and the numbers still move', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(CanvasRenderingContext2D.prototype, 'filter', {
      configurable: true,
      get() {
        return 'none';
      },
      set() {
        /* unsupported */
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await expect(page.locator('#pof-filter-note')).toBeVisible();
  const before = await page.locator('#outTotal').innerText();
  await page.locator('#aperture').evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = '70';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#outTotal')).not.toHaveText(before);
  await expect(page.locator('#outNear')).not.toHaveText('');
});
