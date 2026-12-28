// Photo room keyboard: arrows walk the archive, Escape returns to the gallery.
// AbortController hygiene matches the gallery lightbox (2026-06-09).

let kbAbort: AbortController | null = null;

function initKeyboardNav() {
  kbAbort?.abort();
  kbAbort = null;
  const prev = document.getElementById('nav-prev') as HTMLAnchorElement | null;
  const next = document.getElementById('nav-next') as HTMLAnchorElement | null;
  const returnLinks = document.querySelectorAll<HTMLAnchorElement>('a[data-photo-return]');
  if (!prev && !next && !returnLinks.length) return;
  kbAbort = new AbortController();
  const { signal } = kbAbort;

  // A photograph in a body of work leads back to it, unless the visitor came
  // out of the archive: then the way back is the way they came.
  let from = '';
  try { from = sessionStorage.getItem('jw-photo-from') || ''; } catch {}
  if (from === 'archive') returnLinks.forEach((a) => {
    if (!a.dataset.file || a.dataset.photoReturn) return;
    a.href = '/photography/archive/';
    a.dataset.photoReturn = a.dataset.file;
    a.querySelector('[data-return-name]')!.textContent = 'Archive';
  });

  returnLinks.forEach((a) => {
    a.addEventListener('click', () => {
      const file = a.dataset.photoReturn || '';
      if (!file) return;
      try { sessionStorage.setItem('jw-return-photo', file); } catch {}
    }, { signal });
  });

  function handleKey(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;

    if (e.key === 'Escape') {
      const back = returnLinks[0];
      if (!back) return;
      e.preventDefault();
      back.click();
      return;
    }

    if (e.key === 'ArrowLeft' && prev) {
      e.preventDefault();
      prev.click();
    } else if (e.key === 'ArrowRight' && next) {
      e.preventDefault();
      next.click();
    }
  }

  document.addEventListener('keydown', handleKey, { signal });

  const hero = document.querySelector('section:first-of-type');
  if (hero && (prev || next)) {
    hero.addEventListener('mouseenter', () => {
      if (prev) prev.style.opacity = '0.6';
      if (next) next.style.opacity = '0.6';
    }, { signal });
    hero.addEventListener('mouseleave', () => {
      if (prev) prev.style.opacity = '';
      if (next) next.style.opacity = '';
    }, { signal });
  }
}

initKeyboardNav();
document.addEventListener('astro:after-swap', initKeyboardNav);
document.addEventListener('astro:before-swap', () => {
  kbAbort?.abort();
  kbAbort = null;
});
