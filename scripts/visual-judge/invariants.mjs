// Design-system invariant helpers for the visual judge.
// Distilled from docs/DESIGN.md and docs/design-manifest.json.
// Capture records facts; judge maps them to measured findings.

export const BANNED_PHRASES = [
  'satellite communications',
  'incident command',
  'enterprise operations',
];

export const TOGGLE_SELECTOR = [
  '.theme-toggle',
  '[data-theme-toggle]',
  '[data-display-toggle]',
  '[data-oled-toggle]',
  '#theme-toggle',
  'button[aria-label*="theme" i]',
  'button[aria-label*="display mode" i]',
].join(', ');

export function collectInvariantFacts() {
  const header = document.querySelector('#site-header');
  const toggles = [...document.querySelectorAll(
    '.theme-toggle, [data-theme-toggle], [data-display-toggle], [data-oled-toggle], #theme-toggle',
  )].map((el) => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''));

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const contact = header
    ? [...header.querySelectorAll('a[href^="mailto:"]')].filter((a) => {
        if (!visible(a)) return false;
        const label = (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim();
        return /contact/i.test(label);
      })
    : [];

  const resume = header
    ? [...header.querySelectorAll('a')].filter((a) => /resume|résumé/i.test(a.textContent || '') || /\.pdf$/i.test(a.getAttribute('href') || ''))
    : [];

  const heroes = [...document.querySelectorAll('[data-hero-under] img, .beyond-banner__img, .hero-bleed img, #hero-img')];
  const washed = [];
  const missingDims = [];
  for (const img of heroes) {
    const cls = typeof img.className === 'string' ? img.className : '';
    if (/\bopacity-/.test(cls)) washed.push(img.getAttribute('src') || cls);
    if (!img.getAttribute('width') || !img.getAttribute('height')) missingDims.push(img.getAttribute('src') || 'img');
  }

  const text = (document.body.innerText || '').toLowerCase();
  const banned = [];
  for (const phrase of ['satellite communications', 'incident command', 'enterprise operations']) {
    if (text.includes(phrase)) banned.push(phrase);
  }

  return {
    themeToggles: toggles.slice(0, 8),
    contactCtaCount: contact.length,
    resumeInHeader: resume.length,
    heroWashes: washed.slice(0, 8),
    heroMissingDims: missingDims.slice(0, 8),
    bannedPhrases: banned,
    oledCanvas: getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)',
  };
}
