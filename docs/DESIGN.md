# DESIGN.md

Platform design system for thejohndwilliams.com.
Adopted 2026-12-23 under John's dated approval.
Where this file and CLAUDE.md disagree on canvas tone, this file wins:
OLED black is the sole default. VOICE.md still wins on public copy.

## Founding principles

1. Quiet luxury, dark ambition. The audience is high class and high status.
   Every page should impress at first glance, then stay silent.
2. Zero toggles. It just works. Primary chrome never asks the visitor to
   pick a theme, density, contrast, or display mode. OLED black, fluid
   layout, reduced motion, wide gamut, HDR, and safe-area insets adapt
   on their own.
3. Artwork is the design language. John's real gallery photographs hang
   as museum specimen plates. Never fabricate an image. Never wash a
   photograph with glass or opacity.
4. One light. Hierarchy is brightness in the cream family. No hue accent.
5. OPSEC and CSP stay locked. Public strings stay generic. Scripts stay
   external. `script-src 'self'`.

## Canvas and tonal ladder

The canvas is true OLED black.

| Token | Value | Role |
| --- | --- | --- |
| `--surface-0` | `#000000` | OLED canvas, body, default midnight |
| `--surface-1` | `#050505` | Recessed well |
| `--surface-2` | `#0a0a0a` | Former midnight, now a raised step |
| `--surface-3` | `#0f0f0f` | Quiet band |
| `--surface-4` | `#111111` | Nested panel |
| `--surface-5` | `#141414` | Elevated section |
| `--surface-6` | `#1a1a1a` | Charcoal separator field |
| `--surface-7` | `#242424` | Hairline-adjacent fill |
| `--surface-8` | `#2e2e2e` | Rare inset |
| `--surface-9` | `#3d3d3d` | Strongest dark step, never a hue |

`--bg-base` aliases `--surface-0`. `--bg-elevated` aliases `--surface-2`.
`.section-light` uses `--bg-elevated` so rooms still alternate without
leaving the OLED family.

## Ink

Three warm cream steps. No fourth hue.

| Token | Value | Role |
| --- | --- | --- |
| `--ink-1` | `#F4EADE` | Primary cream, titles, lit nav |
| `--ink-2` | `#C6B498` | Secondary cream |
| `--ink-3` | `#868686` | Mute prose, WCAG AA on OLED and on `#141414` |

Stone `#A89F8C` remains a warm secondary for captions, never a new accent.

## Hairlines

| Token | Value |
| --- | --- |
| `--hairline` | `rgba(244, 234, 222, 0.12)` |
| `--hairline-strong` | `rgba(244, 234, 222, 0.22)` |

Rules are 1px. No drop shadows used as decoration.

## Typography

- Display: EB Garamond, weight 400. No font-light.
- UI: IBM Plex Sans.
- Figures and plate numbers: JetBrains Mono with `tabular-nums`.
- Fluid root size already scales from 16px to 18px. Keep it.
- Captions stay under eight words, declarative.

## Gallery-plate grammar

A specimen plate is a real photograph from `src/data/photography.ts`,
hung on OLED black with generous negative space.

- Plate number: two digits, tabular, mono, cream mute.
- Title: one word, lowercase, matching the photograph's category register.
- Meta: camera, focal length, aperture, shutter, ISO when the archive has them.
- Hairline under the plate, never a card chrome stack.
- Display width never exceeds the native bitmap width.
- Hero photographs never receive `opacity-*`.
- Image tiles stay clean. Glass belongs to controls, panels, and bars.

## Liquid Glass ceiling

- At most one glass surface competing for attention on a screen.
- Blur `<= 44px`. Saturate `<= 1.85`.
- Never `backdrop-filter: url()`. Never CSS `mask-image: url()`.
- Children of glass need `position: relative` and a z-index.
- Pointer caustics only under `(hover: hover)`.
- All motion freezes under `prefers-reduced-motion`.

## Zero toggles. It just works.

Primary site chrome (header, footer, layout) carries zero display, theme,
OLED, density, or mode toggles.

Adaptation is automatic:

- Fluid type, spacing, and containers across phone, tablet, desktop, and ultrawide.
- `viewport-fit=cover` and `env(safe-area-inset-*)` for notches and side islands.
- `prefers-reduced-motion` disables Lenis, reveal travel, and decorative motion.
- `color-gamut: p3` loads the wide-gamut stone palette.
- `dynamic-range: high` may lift cream slightly. No visitor switch.
- OLED `#000000` is the first paint. No `localStorage` theme key.

Dedicated interactive studies may keep direct-manipulation controls that
the study itself requires: gallery category lists, lightbox, case-study
instruments, Beyond plane and point tools, Measured Light zone picks.
Those are instruments, not display-mode chrome.

## Wayfinding

The locked four-slot header stays: Photography, Work, Beyond, About,
plus the single ivory Contact CTA. No Resume pill in the header.

Each of the six `/work/*` case studies carries a quiet editorial rail
across the full body of work. Print styles hide screen chrome and keep
the whitepaper.

The footer is a print colophon: Core Wings, Fine Print, John 15:13.
It wraps on small screens and never overflows.

## OPSEC and CSP

- No employer or product names in prose, except the cleared Work record
  and resume PDF already approved.
- Banned phrases stay banned.
- Zero em-dashes in public copy, comments, docs, and tests.
- Zero inline `<script>` tags. `script-src 'self'`.
- `Cross-Origin-Resource-Policy: same-origin`.
- Keep `vite.build.cssMinify = 'esbuild'` so `backdrop-filter` survives.

## In Service

The home page keeps one In Service section. The four organizations stay:
Global Christian Relief, Restoring Faith, STCH Ministries, St. Jude.
Each keeps John's existing photograph.

Plates hang on OLED black with hairline captions, tabular numbers, and
the organization's own line. No logos, no donation buttons, no badges,
and no claims about personal giving. The register is Matthew 6:1-4:
the houses and the artwork, quietly.

## Motion grammar

Phase 2, Draft PR. Shared choreography lives in `src/lib/motion.ts`.

- Reveals travel a short distance on `--ease-reveal`. Stagger steps are 70ms.
- `astro:before-swap` disconnects observers and aborts listeners.
- `prefers-reduced-motion: reduce` is a static path: content is shown, travel
  and decorative motion stop, Lenis stays off.
- The home time-of-day hero still crossfades once after decode. Reduced motion
  keeps the midday frame. The banner is never removed.
- Pointer specular writes `--mx` and `--my` through CSSOM. Hover effects stay
  gated to `(hover: hover)`.

## Atmospheric dither

`/beyond/` and `/measured-light/` carry an ultra-low-opacity monochrome dither
on dark section seams. Hero photographs and gallery tiles stay clean. The layer
stands down under reduced motion, reduced transparency, and slow refresh.

## Phase 3 cohesion

Draft PR. Tracks 3A, 3B and 3C sit on the OLED ladder and the Phase 2
motion runtime.

- `/work/public-ledger/evals/` opens with pass rate, regressions and last
  run, then a monochrome family matrix and a dithered trend. Empty cells
  stay empty until a live run exists. The Worker stays parked.
- Effort Curve (k = 1 / 2 / 3) on that page plots wall-clock, quality and
  early-exit rate. Until a live run exists the figures are labeled
  illustrative seed, never live telemetry.
- The six `/work/*` studies share metadata plates, gate strips, and the
  body-of-work rail. Cleared copy stays.
- `/photography/` and `/measured-light/` hang optical plates, keep tiles
  clean, and walk with ArrowLeft, ArrowRight and Escape.

## Phase 4 systems atlas and design loop

Draft PR. Track 4A and 4B sit on the OLED ladder and the Phase 2 motion
runtime.

- `/beyond/systems-atlas/` is a Canvas 2D routing study of four policy
  gates. The script loads only on that route. Reduced motion holds a
  stepped field. Telemetry uses tabular figures.
- `docs/design-manifest.json` is the machine-readable subset of this
  file. Agents read DESIGN.md and the manifest before editing UI.
- Visual judge measured checks now cover theme toggles, the Contact CTA,
  hero washes, banned phrases, and the OLED canvas.

## What this phase does not do

- Does not add a `/writing` surface.
- Does not add a `/service/` page or a philanthropy section on `/about/`.
- Does not add display, theme, or motion toggles.
- Does not deploy the eval Worker.
- Does not ship visual experiments that need a second owner review cycle
  beyond this Draft PR.
