/**
 * Shared motion and reveal choreography.
 * ClientRouter swaps replace the page tree. Observers and listeners
 * tear down on astro:before-swap so detached DOM cannot leak.
 * Reduced motion is a static path: content is shown, travel is skipped.
 */

export const EASE_REVEAL = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
export const EASE_SMOOTH = 'cubic-bezier(0.4, 0, 0.2, 1)';
export const EASE_DISCLOSE = 'cubic-bezier(0.2, 0, 0, 1)';

type LenisLike = {
  scrollTo: (target: number | HTMLElement, options?: unknown) => void;
  start?: () => void;
};

type MotionWindow = Window & {
  __lenis?: LenisLike;
  __revealReady?: boolean;
  __motionBound?: boolean;
};

let revealObserver: IntersectionObserver | null = null;
let exifObserver: IntersectionObserver | null = null;
let bottomNavAbort: AbortController | null = null;
let specularAbort: AbortController | null = null;

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getLenis(): LenisLike | undefined {
  return (window as MotionWindow).__lenis;
}

function showReveals(els: NodeListOf<Element> | Element[]): void {
  els.forEach((el) => el.classList.add('visible'));
}

export function initReveal(): void {
  revealObserver?.disconnect();
  revealObserver = null;
  (window as MotionWindow).__revealReady = true;
  const els = document.querySelectorAll('.reveal, .stagger-children');
  if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
    showReveals(els);
    return;
  }
  const observer = (revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -56px 0px' },
  ));
  els.forEach((el) => observer.observe(el));
}

export function initExifReveal(): void {
  exifObserver?.disconnect();
  exifObserver = null;
  const rows = document.querySelectorAll<HTMLElement>('.exif-row');
  if (!rows.length) return;
  if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
    rows.forEach((row) => row.classList.add('is-in'));
    return;
  }
  const observer = (exifObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.28, rootMargin: '0px 0px -40px 0px' },
  ));
  rows.forEach((row) => observer.observe(row));
}

export function initBottomNav(): void {
  bottomNavAbort?.abort();
  bottomNavAbort = null;
  const btn = document.getElementById('back-to-top');
  if (!btn) return;
  bottomNavAbort = new AbortController();
  const signal = bottomNavAbort.signal;
  const setBackToTop = (visible: boolean) => {
    btn.classList.toggle('is-visible', visible);
    if (visible) {
      btn.tabIndex = 0;
      btn.setAttribute('aria-hidden', 'false');
    } else {
      if (document.activeElement === btn) (btn as HTMLElement).blur();
      btn.tabIndex = -1;
      btn.setAttribute('aria-hidden', 'true');
    }
  };
  let ticking = false;
  // It offers itself on the way back up, and stays off the photographs and
  // off the close the rest of the time.
  let turn = window.scrollY;
  let up = false;
  const syncBackToTop = () => {
    const y = window.scrollY;
    if (Math.abs(y - turn) > 8) { up = y < turn; turn = y; }
    const close = y + window.innerHeight > document.documentElement.scrollHeight - 320;
    setBackToTop(window.innerWidth >= 768 && y > 600 && up && !close);
  };
  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        syncBackToTop();
        ticking = false;
      });
    },
    { passive: true, signal },
  );
  syncBackToTop();
  btn.addEventListener(
    'click',
    () => {
      const reduce = prefersReducedMotion();
      const lenis = getLenis();
      if (!reduce && lenis?.scrollTo) {
        lenis.scrollTo(0);
        return;
      }
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    },
    { signal },
  );
}

export function initGlassSpecular(): void {
  specularAbort?.abort();
  specularAbort = null;
  if (prefersReducedMotion()) return;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!canHover) return;
  specularAbort = new AbortController();
  const selector =
    '.glass-card, .glass-panel, .glass-chip-rail, .glass-disc, #site-header, footer.glass-footer';
  let pending = false;
  let lastX = 0;
  let lastY = 0;
  window.addEventListener(
    'pointermove',
    (e) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const el = document.elementFromPoint(lastX, lastY)?.closest(selector);
        if (!(el instanceof HTMLElement)) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const mx = ((lastX - rect.left) / rect.width) * 100;
        const my = ((lastY - rect.top) / rect.height) * 100;
        el.style.setProperty('--mx', `${mx}%`);
        el.style.setProperty('--my', `${my}%`);
      });
    },
    { passive: true, signal: specularAbort.signal },
  );
}

let discloseAbort: AbortController | null = null;

export function bindDisclose(root: ParentNode = document): void {
  discloseAbort?.abort();
  discloseAbort = null;
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-disclose]');
  if (!buttons.length) return;
  discloseAbort = new AbortController();
  const { signal } = discloseAbort;
  buttons.forEach((btn) => {
    const panelId = btn.getAttribute('aria-controls');
    const panel = panelId ? document.getElementById(panelId) : null;
    if (!panel) return;
    const sync = (open: boolean) => {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.hidden = !open;
      panel.classList.toggle('is-open', open);
      if (!prefersReducedMotion()) {
        panel.style.transition = `opacity 220ms ${EASE_DISCLOSE}`;
      } else {
        panel.style.transition = 'none';
      }
    };
    sync(btn.getAttribute('aria-expanded') === 'true');
    btn.addEventListener(
      'click',
      () => {
        sync(btn.getAttribute('aria-expanded') !== 'true');
        // Safari does not focus a button on click, so Escape never reached it.
        btn.focus({ preventScroll: true });
      },
      { signal },
    );
    btn.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') {
          event.preventDefault();
          sync(false);
          btn.focus();
        }
      },
      { signal },
    );
  });
}

export function teardownMotion(): void {
  revealObserver?.disconnect();
  revealObserver = null;
  exifObserver?.disconnect();
  exifObserver = null;
  bottomNavAbort?.abort();
  bottomNavAbort = null;
  specularAbort?.abort();
  specularAbort = null;
  discloseAbort?.abort();
  discloseAbort = null;
}

export function bootMotion(): void {
  teardownMotion();
  initReveal();
  initExifReveal();
  initBottomNav();
  initGlassSpecular();
  bindDisclose();
}

export function bindMotionRuntime(): void {
  const w = window as MotionWindow;
  if (w.__motionBound) {
    bootMotion();
    return;
  }
  w.__motionBound = true;
  bootMotion();
  document.addEventListener('astro:page-load', bootMotion);
  document.addEventListener('astro:after-swap', bootMotion);
  document.addEventListener('astro:before-swap', teardownMotion);
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  motionQuery.addEventListener('change', () => {
    bootMotion();
  });
}
