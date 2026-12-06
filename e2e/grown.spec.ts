// /grown/. Ports the prototype's Playwright checks: 390, 768, and 1440,
// including no-JS, reduced motion, the damage switch, and print.
// The study idles after growth. Buttons are real controls, at least 44px.
import { test, expect, type Page } from '@playwright/test';

const WIDTHS = [
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
] as const;

type Nca = {
  ready: boolean;
  steps: number;
  running: boolean;
  model: string;
  ring: { on: boolean; x: number; y: number; r: number };
  aliveCount: () => number;
  stepMs: () => number[];
  eraseAt: (x: number, y: number, r: number) => boolean;
};

async function ready(page: Page): Promise<void> {
  await page.goto('/grown/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => {
    const n = (window as unknown as { __nca?: { ready: boolean } }).__nca;
    return n?.ready === true;
  });
}

for (const vp of WIDTHS) {
  test.describe(`grown at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'no-preference' });

    test('column, still, controls, and plain-text explainer', async ({ page }) => {
      const reqs: string[] = [];
      page.on('requestfinished', (r) => reqs.push(r.url().split('/').pop() ?? ''));
      await ready(page);

      await expect(page.getByRole('heading', { level: 1, name: /Grown/ })).toBeVisible();
      await expect(page.locator('#c')).toHaveAttribute('role', 'img');
      await expect(page.locator('#c')).toHaveAttribute('aria-describedby', 'nca-howto');
      await expect(page.locator('#nca-howto')).toBeVisible();
      await expect(page.locator('#nca-howto')).toContainText('arrow keys');
      await expect(page.locator('#still')).toHaveClass(/is-hidden/);
      await expect(page.locator('#controls')).toBeVisible();
      await expect(page.locator('#switch')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Regrow from seed' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Erase a patch' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Inside the model' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'With damage' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Without damage' })).toBeVisible();
      await expect(page.getByText('The letters are not copied in')).toBeVisible();
      await expect(page.locator('.grown-facts')).toContainText('8,320');
      await expect(page.locator('.grown-facts')).toContainText('6.5 ms');
      await expect(page.getByRole('link', { name: 'Growing Neural Cellular Automata' })).toBeVisible();
      await expect(page.locator('#grown .btn-primary')).toHaveCount(0);
      await expect(page.locator('a[href="/grown/"]')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Contact' }).first()).toBeVisible();

      const touch = await page.locator('#c').evaluate((el) => getComputedStyle(el).touchAction);
      expect(touch).toBe('none');

      const fit = await page.evaluate(() => {
        const d = document.documentElement;
        const doc = Math.max(d.scrollWidth - d.clientWidth, document.body.scrollWidth - d.clientWidth);
        const vw = d.clientWidth;
        const pastEdge = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.right > vw + 1 || r.left < -1;
        };
        const label = (el: Element) => `${el.tagName}.${String((el as HTMLElement).id || el.className).slice(0, 48)}`;
        const wide = [...document.querySelectorAll('#grown *')].filter(pastEdge).map(label).slice(0, 8);
        const outside = [...document.querySelectorAll('body *')]
          .filter((el) => pastEdge(el) && !el.closest('#grown'))
          .map((el) => ({ label: label(el), header: Boolean(el.closest('#site-header')) }));
        const buttons = [...document.querySelectorAll('button')]
          .filter((b) => (b as HTMLElement).offsetParent)
          .map((b) => Math.round(b.getBoundingClientRect().height));
        return { doc, wide, outside, minBtn: Math.min(...buttons) };
      });
      expect(fit.wide, fit.wide.join(', ')).toEqual([]);
      expect(fit.minBtn).toBeGreaterThanOrEqual(44);
      // 390 and 1440: the document does not scroll sideways.
      // At 768 the shared desktop nav (md:flex) is already wider than the
      // viewport on the other pages. The study column is not the cause.
      if (vp.width === 768 && fit.doc > 0) {
        expect(fit.outside.length, fit.outside.map((n) => n.label).join(', ')).toBeGreaterThan(0);
        expect(fit.outside.every((n) => n.header), fit.outside.map((n) => n.label).join(', ')).toBe(true);
      } else {
        expect(fit.doc, `document is ${fit.doc}px wider than the viewport`).toBeLessThanOrEqual(0);
      }

      expect(reqs).toContain('nca_bundle.bin');
      expect(reqs).toContain('nca_still.png');
      expect(reqs).not.toContain('nca_og.png');
      expect(reqs).not.toContain('nca_print.png');
      expect(reqs).not.toContain('nca_bundle_nodamage.bin');
    });
  });

  test.describe(`grown reduced motion at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce' });

    test('starts on the snapshot and can still heal', async ({ page }) => {
      await ready(page);
      const info = await page.evaluate(() => {
        const n = (window as unknown as { __nca: { steps: number; running: boolean; aliveCount: () => number } }).__nca;
        return { steps: n.steps, running: n.running, alive: n.aliveCount() };
      });
      expect(info.steps).toBe(400);
      expect(info.running).toBe(false);
      expect(info.alive).toBeGreaterThan(200);
      if (vp.width === 390) {
        await page.click('#erase');
        await page.waitForFunction(() => {
          const n = (window as unknown as { __nca?: { steps: number; running: boolean } }).__nca;
          return Boolean(n && n.steps > 400 && n.running);
        });
      }
    });
  });
}

test.describe('grown behavior', () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });

  test('pause, brush, erase, keyboard, inside, switch, and idle', async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await ready(page);
    await page.waitForTimeout(1200);

    const samples = await page.evaluate(() => {
      const n = (window as unknown as { __nca: Nca }).__nca;
      return n.stepMs();
    });
    expect(samples.length).toBeGreaterThan(10);

    await page.waitForFunction(() => {
      const n = (window as unknown as { __nca?: Nca }).__nca;
      return Boolean(n && n.aliveCount() >= 24);
    });
    if (await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.running)) {
      await page.click('#pp');
    }
    await expect(page.locator('#pp')).toHaveText('Play');
    const held = await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.steps);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.steps)).toBe(held);

    const box = await page.locator('#c').boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.move(box!.x + box!.width * 0.08, box!.y + box!.height * 0.2);
    await page.waitForTimeout(100);
    const ring = await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.ring);
    expect(ring.r).toBe(4.5);
    expect(ring.on).toBe(true);
    const px = await page.evaluate(({ x, y, r }) => {
      const c = document.getElementById('c') as HTMLCanvasElement;
      const sx = c.width / 56;
      const sy = c.height / 40;
      const rx = Math.floor((x + 0.5 + r) * sx);
      const ry = Math.floor((y + 0.5) * sy);
      const d = c.getContext('2d')!.getImageData(rx, ry, 1, 1).data;
      return [d[0], d[1], d[2], rx, ry];
    }, { x: ring.x, y: ring.y, r: ring.r });
    await page.mouse.move(box!.x - 30, box!.y - 30);
    await page.waitForTimeout(100);
    const off = await page.evaluate(({ rx, ry }) => {
      const c = document.getElementById('c') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(rx, ry, 1, 1).data;
      return [d[0], d[1], d[2]];
    }, { rx: px[3], ry: px[4] });
    expect(px[0] + px[1] + px[2]).toBeGreaterThan(off[0] + off[1] + off[2] + 60);

    const before = await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.aliveCount());
    await page.click('#erase');
    const after = await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.aliveCount());
    expect(after).toBeLessThan(before);

    const x0 = await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.ring.x);
    await page.focus('#c');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    const x1 = await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.ring.x);
    expect(x1).toBeGreaterThan(x0);

    await page.click('#inside-btn');
    await page.waitForTimeout(200);
    const inside = await page.evaluate(() => {
      const c = document.getElementById('chan') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 40 || d[i + 2] > 40) lit++;
      const panel = document.getElementById('inside') as HTMLElement;
      return {
        hidden: panel.hidden,
        pressed: document.getElementById('inside-btn')!.getAttribute('aria-pressed'),
        lit,
      };
    });
    expect(inside.hidden).toBe(false);
    expect(inside.pressed).toBe('true');
    expect(inside.lit).toBeGreaterThan(200);

    await page.evaluate(() => {
      const n = (window as unknown as { __nca: Nca }).__nca;
      for (let i = 0; i < 6; i++) n.eraseAt(28, 20, 60);
    });
    await expect(page.locator('#again')).toBeVisible();
    await expect(page.locator('#again')).toContainText('Nothing is left to repair.');
    await expect(page.locator('#pp')).toHaveText('Play');
    expect(await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.running)).toBe(false);
    await page.click('#again-btn');
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.steps)).toBeLessThan(40);
    await expect(page.locator('#again')).toBeHidden();

    await page.click('.step-btn[data-step="seed"]');
    await page.waitForTimeout(100);
    const seed = await page.evaluate(() => {
      const n = (window as unknown as { __nca: Nca }).__nca;
      return { s: n.steps, a: n.aliveCount(), r: n.running };
    });
    expect(seed).toEqual({ s: 0, a: 1, r: false });

    await page.click('.step-btn[data-step="damage"]');
    await page.waitForFunction(() => (window as unknown as { __nca?: Nca }).__nca?.running === true);

    await page.locator('.seg[data-model="plain"]').click();
    await page.waitForFunction(() => (window as unknown as { __nca?: Nca }).__nca?.model === 'plain');
    await page.locator('.seg[data-model="repair"]').click();
    await page.waitForFunction(() => (window as unknown as { __nca?: Nca }).__nca?.model === 'repair');

    await page.click('#regrow');
    await page.waitForFunction(() => {
      const n = (window as unknown as { __nca?: Nca }).__nca;
      return Boolean(n && n.running && n.steps > 0);
    });
    // The cap is what idles the loop. Advance the grid on this thread, then
    // let the animation frames take it across the cap. A phone-sized WebKit
    // run otherwise spends the whole wait inside requestAnimationFrame.
    await page.evaluate(() => {
      const n = (window as unknown as { __nca: Nca & { step: (f?: number) => void } }).__nca;
      while (n.running && n.steps < 390) n.step(1);
    });
    await page.waitForFunction(() => {
      const n = (window as unknown as { __nca?: Nca }).__nca;
      return Boolean(n && n.steps >= 400 && n.running === false);
    }, undefined, { timeout: 15_000 });
    const idle = await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.steps);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __nca: Nca }).__nca.steps)).toBe(idle);

    const noise = errors.filter((e) => !/favicon/i.test(e));
    expect(noise).toEqual([]);
  });
});

test('grown load failure shows the still and disables the controls', async ({ page }) => {
  await page.route('**/nca_bundle.bin', (route) => route.abort());
  await page.goto('/grown/');
  await page.waitForFunction(() => {
    const fail = document.getElementById('fail');
    return Boolean(fail && !fail.hidden);
  });
  const fl = await page.evaluate(() => ({
    fail: !(document.getElementById('fail') as HTMLElement).hidden,
    still: !document.getElementById('still')!.classList.contains('is-hidden'),
    disabled: [...document.querySelectorAll('#controls button')].every((b) => (b as HTMLButtonElement).disabled),
  }));
  expect(fl.fail).toBe(true);
  expect(fl.still).toBe(true);
  expect(fl.disabled).toBe(true);
});

test('grown without JavaScript shows the still and hides the controls', async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  try {
    await page.goto('/grown/', { waitUntil: 'networkidle' });
    await expect(page.locator('#still')).toBeVisible();
    await expect(page.locator('#controls')).toBeHidden();
    await expect(page.locator('#caption')).toContainText('single seed cell');
    await expect(page.getByText('The letters are not copied in')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('grown print uses the ink still', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await ready(page);
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(200);
  const pr = await page.evaluate(() => ({
    canvas: getComputedStyle(document.getElementById('c')!).display,
    after: getComputedStyle(document.getElementById('viewport')!, '::after').content,
  }));
  expect(pr.canvas).toBe('none');
  expect(pr.after).toContain('nca_print.png');
});
