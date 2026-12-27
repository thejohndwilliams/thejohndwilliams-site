/**
 * The list on /beyond/. Point at a name, or reach it with the keyboard, and
 * its photograph takes the wall; it stays while the hand crosses to it, and
 * the first photograph returns when the hand leaves. A name brushed on the way
 * to a photograph is not a choice, so a change waits a moment. Without this
 * script the stylesheet shows it for as long as the name is under the hand.
 */
const DWELL = 110;
let abort: AbortController | null = null;

function init(): void {
  abort?.abort();
  const wall = document.querySelector<HTMLElement>('[data-ways]');
  if (!wall) return;
  abort = new AbortController();
  const { signal } = abort;
  const ways = [...wall.querySelectorAll<HTMLElement>('[data-way]')];
  let wait = 0;
  const show = (on: HTMLElement | null, after = 0) => {
    window.clearTimeout(wait);
    wait = window.setTimeout(() => ways.forEach((way) => way.classList.toggle('is-on', way === on)), after);
  };
  signal.addEventListener('abort', () => window.clearTimeout(wait));
  wall.classList.add('is-live');
  for (const way of ways) {
    const name = way.querySelector<HTMLElement>('.way__name');
    name?.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') show(way, ways.some((w) => w.classList.contains('is-on')) ? DWELL : 0);
    }, { signal });
    name?.addEventListener('pointerleave', () => window.clearTimeout(wait), { signal });
    way.addEventListener('focusin', () => show(way), { signal });
  }
  wall.addEventListener('pointerleave', () => show(null), { signal });
  wall.addEventListener('focusout', (e) => { if (!wall.contains(e.relatedTarget as Node | null)) show(null); }, { signal });
}

init();
document.addEventListener('astro:after-swap', init);
