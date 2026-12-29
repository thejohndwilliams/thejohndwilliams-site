/**
 * experience.ts - the record on /work (src/components/ExperienceRecord.astro).
 *
 * 1. The passage: a photograph comes up, holds, and goes down as the page is
 *    scrolled, while the verse gives way to the title of the record. The light
 *    follows the scroll; the words change once, in time, so nobody is ever left
 *    reading two at once.
 * 2. The ribbon draws its spans as it comes up from the foot of the window,
 *    and is whole before it is read.
 * 3. The entry being read lights its span. Pointing at another takes over.
 *
 * Reduced motion and no script: everything stands, whole, one under the other.
 */
import { ease, motionAllowed, runScenes, span } from './scrub';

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

  const passage = root.querySelector<HTMLElement>('[data-passage]');
  const list = root.querySelector<HTMLElement>('.xp-list');
  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-xp-item]'));
  const spanFor = (id: string) => ribbon.querySelector<HTMLElement>(`[data-xp-span="${id}"]`);

  let read: HTMLElement | null = null;
  let pointed: HTMLElement | null = null;
  const light = () => {
    const lit = pointed ?? read;
    for (const item of items) {
      for (const el of [item, spanFor(item.dataset.xpItem!)]) el?.classList.toggle('is-lit', item === lit);
    }
    list?.classList.toggle('is-reading', !!read);
  };
  for (const item of items) {
    for (const el of [item, spanFor(item.dataset.xpItem!)]) {
      el?.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { pointed = item; light(); } }, { signal });
      el?.addEventListener('pointerleave', () => { pointed = null; light(); }, { signal });
    }
  }

  const moving = motionAllowed();
  passage?.classList.toggle('is-live', moving);
  if (moving && list) {
    // The line of reading: a little under the middle, clear of the ribbon.
    const line = new IntersectionObserver((seen) => {
      for (const s of seen) {
        const item = s.target as HTMLElement;
        if (s.isIntersecting) read = item;
        else if (read === item) read = null;
      }
      light();
    }, { rootMargin: '-56% 0px -43.9% 0px' });
    items.forEach((el) => line.observe(el));
    signal.addEventListener('abort', () => line.disconnect());
  }

  runScenes([
    ...(passage && moving ? [
      {
        el: passage,
        mode: 'enter' as const,
        from: 1,
        to: 0.3,
        render(p: number) { passage.style.setProperty('--rise', ease(p).toFixed(3)); },
      },
      {
        el: passage,
        mode: 'pin' as const,
        render(p: number) {
          passage.style.setProperty('--fall', ease(span(p, 0.42, 0.95)).toFixed(3));
          passage.classList.toggle('is-title', p > 0.5);
        },
      },
    ] : []),
    {
      el: ribbon,
      mode: 'enter',
      from: 1,
      to: 0.66,
      render(p) { ribbon.style.setProperty('--play', ease(p).toFixed(4)); },
    },
  ], signal);

  document.addEventListener('astro:before-swap', teardown, { once: true, signal });
}

initExperience();
document.addEventListener('astro:after-swap', initExperience);
