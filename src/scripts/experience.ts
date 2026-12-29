/**
 * experience.ts - the record on /work (src/components/ExperienceRecord.astro).
 *
 * Two jobs, both optional enhancements:
 * 1. A playhead sweeps the time axis as the section arrives, so each span
 *    draws from its start date to where time has reached (--play, 0 to 1).
 *    Scroll drives it; scrolling back rewinds it. Reduced motion: whole.
 * 2. Pointing at an entry lights its span, and at a span its entry, so the
 *    list and the ribbon read as one object.
 */
import { ease, runScenes, span } from './scrub';

let abort: AbortController | null = null;

function teardown(): void {
  abort?.abort();
  abort = null;
}

export function initExperience(): void {
  teardown();
  const root = document.querySelector<HTMLElement>('[data-xp]');
  const ribbon = root?.querySelector<HTMLElement>('[data-xp-ribbon]');
  if (!root || !ribbon) return;
  abort = new AbortController();
  const { signal } = abort;

  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-xp-item]'));
  const spanFor = (id: string) => ribbon.querySelector<HTMLElement>(`[data-xp-span="${id}"]`);

  for (const item of items) {
    const bar = spanFor(item.dataset.xpItem!);
    const light = (on: boolean) => { for (const el of [item, bar]) el?.classList.toggle('is-lit', on); };
    for (const el of [item, bar]) {
      el?.addEventListener('pointerenter', () => light(true), { signal });
      el?.addEventListener('pointerleave', () => light(false), { signal });
    }
  }

  runScenes([
    {
      el: ribbon,
      mode: 'enter',
      from: 0.92,
      to: 0.4,
      render(p) {
        ribbon.style.setProperty('--play', ease(span(p, 0, 1)).toFixed(4));
      },
    },
  ], signal);

  document.addEventListener('astro:before-swap', teardown, { once: true, signal });
}

initExperience();
document.addEventListener('astro:after-swap', initExperience);
