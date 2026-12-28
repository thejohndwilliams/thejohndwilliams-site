/**
 * A list of names and one picture: /beyond/, and the work on Home. Point at a name, or reach it with the keyboard, and
 * its photograph takes the wall; it stays while the hand crosses to it, and
 * the first photograph returns when the hand leaves. A name brushed on the way
 * to a photograph is not a choice, so a change waits a moment. Without this
 * script the stylesheet shows it for as long as the name is under the hand.
 * `data-keep`: the list always shows one, so the last one chosen stays.
 */
const DWELL = 110;
let abort: AbortController | null = null;

function listen(wall: HTMLElement, signal: AbortSignal): void {
  const ways = [...wall.querySelectorAll<HTMLElement>('[data-way]')];
  const keep = wall.hasAttribute('data-keep');
  let wait = 0;
  const show = (on: HTMLElement | null, after = 0) => {
    window.clearTimeout(wait);
    if (!on && keep) return;
    wait = window.setTimeout(() => {
      ways.forEach((way) => way.classList.toggle('is-on', way === on));
      // A drawing plays the first time it is asked for.
      if (on?.hasAttribute('data-finding')) window.requestAnimationFrame(() => on.classList.add('is-in'));
    }, after);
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

function init(): void {
  abort?.abort();
  abort = new AbortController();
  for (const wall of document.querySelectorAll<HTMLElement>('[data-ways]')) listen(wall, abort.signal);
}

init();
document.addEventListener('astro:after-swap', init);
