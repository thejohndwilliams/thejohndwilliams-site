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
   photograph with glass or opacity. One exception, by John's ruling of
   2026-12-26: the opening on Home (see The opening).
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
- Labels are quiet sentences: IBM Plex Sans, 15px, sentence case, ink-3. No
  small capitals, no tracked mono (round two, 2026-12-26).
- Large figures: EB Garamond with `lining-nums tabular-nums`.
- JetBrains Mono is for things that are code: IDs, hashes, commands.
- Type inside a scaled drawing is set per width, so it reads on a phone.
- Fluid root size already scales from 16px to 18px. Keep it.
- Captions stay under eight words, declarative.

## Gallery-plate grammar

A specimen plate is a real photograph from `src/data/photography.ts`,
hung on OLED black with generous negative space.

- Plate number: two digits, tabular, cream mute.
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

## One left edge

Adopted 2026-12-26. The monogram, every page headline, every section and the
footer start on one line. Three tokens in `global.css` define it: `--shell`
(the room, 72rem to 88rem), `--gutter` (the margin inside it) and `--edge`
(where the text starts, for anything that bleeds past the shell). Use
`.shell`, `.container-wide`, `.container-narrow` or `.hero-lockup`; never a
padding of your own. Reading columns keep their measure and hang from the edge.

Each room's verb (making visible, noticing, proving, lifting, rising) is one
italic Garamond word above the headline, `.eyebrow.verb`, not a label.

## The opening

Home only, once per page life. The photograph arrives behind frosted glass and
clears from its own brightest point outward in about three and a half seconds.
The frost is the photograph's light, blurred in linear light; no tint, no white.
A pointer clears it sooner, scrolling hurries it, and the visitor's hour changes
behind it. When it has opened, the pane is removed and the photograph stands
untouched. It stands down for reduced motion and reduced transparency. Live
glass needs a pointer and a graphics card; phones, slow machines and pages
without script get the same opening from two small stills and CSS.
Do not add it to another page.

## Home

Five sections, one thought each: the photograph, One light, the archive by its
light, the work as findings, In Service. Say it with the picture first.

- One light is a series, hung at one height. Prints arrive light first. The
  caption's share ("5.0% light") lifts the light out of the frame to prove it.
- The archive is 86 columns of measured tones. Its reading walks once and rests
  on the violet sunset, which left the plates for this place.
- Each finding is a figure drawn at build time from the study's own data or
  code, one sentence, and its source. No tags, no description.
- `tests/home-one-light.test.ts` holds every number to its data.

## Showing before saying

Adopted 2026-12-26 for every page. A claim is drawn from the data that proves
it, and the words beside it say what the drawing says.

- **Findings** (`src/utils/findings.ts`, `FindingFigure.astro`): one sentence
  and one figure per study, computed at build. Small on Home, large with the
  names in the drawing on `/work/`, and at the head of a study. No image cards.
- **Study covers** (`StudyCover.astro`): a serif masthead over one photograph,
  small words low in the frame, nothing between them. All six studies. The body
  keeps its heading in the left column and its words in the right; a wide
  figure takes both (`study-layout.css`).
- **Series** (`src/data/series.ts`, `SeriesWall.astro`): a series is a claim
  about light that can be measured in every frame it hangs, and the caption
  shows the proof. One light: only the light. Two lights: the two colors the
  frame is made of. A new series needs a rule, a plate and a test.
- **By color** (`ToneWall.astro`, `scripts/build-tone-wall.mjs`): every
  photograph once, three high, whole frames, in the order of its measured hue.
- **Print pages** (`print-page.css`): the photograph on the shared left edge,
  then one foot of words and measurements. A tall print stands beside its
  words. Camera facts are three plain lines.

## The field

Beyond, after the sunset goes black (2026-12-27, from John's red vortex). The
eight light plates of One light are read in the browser; their lit pixels are
the points, each in the color it had. Every photograph keeps its own band of
the disc, lanterns at the core, so when one is called home it leaves a gap.
Points are added in linear light and spilled once: halation, not a glow filter.
Name a photograph and its light lands on the pixels it came from, then the
photograph comes up under it. It draws only in view, drops its resolution and
then stands down on a slow machine, and is a still under reduced motion. Never
add a point that is not a pixel of a photograph.

## The pane

`/beyond/` has a pane of glass over a photograph the visitor chooses. Each
photograph has its own glass: blocks that clear whole, reeds, or frost. It
clears under the hand and comes back. The frost is the photograph's own
light, never a tint. One slow stroke shows what it does; nothing explains it.
Live glass needs a real graphics card, on a phone too. Everywhere else two
stills under 4 KB and a moving mask do the same. It draws only while something
changes. Reduced motion: a clear circle that stands where the hand puts it.
Reduced transparency: the photograph.

## How it feels

Round three, 2026-12-27, from a frame-by-frame reading of John's bookmarks.

- **A photograph is carried, never swapped.** Follow a link to a photograph and
  the frame on screen travels to its place on the next page; go back and it
  lands on the wall it came from. `src/scripts/photo-carry.ts`. Reduced motion
  and older browsers change pages as before.
- **The room takes the photograph's light.** A print page is lit by the
  strongest color in that frame's own measured tones (`photo-light.ts`), from
  the side it hangs on. Never a category hue.
- **The others step back.** With one print open, its neighbours fall to 22% and
  stay where they are. Under each wall, the wall in miniature: one stroke per
  print, as wide as the print, in its own light; the strokes in view are lit.
- **A sentence lights the words that decide it.** `say` and `lit` in
  `findings.ts`. Quiet is ink-3, lit is ink-1. No bold, no color.
- **The word stands in the photograph.** On Beyond the title is lit into the sky
  behind the tree with `mix-blend-mode: color-dodge`, so black branches and
  black ground stay in front. It rises from the horizon and goes down behind
  it. One page only. It must stay a direct child of the band: a wrapper with
  opacity or a transform ends the blend.
- **The close opens from its sun.** The lone tree is revealed outward from the
  last light as the reader arrives. At rest nothing is laid over it.
- **The chrome leaves the work alone.** The bar steps aside going down and
  returns on any move up or a key press. Back to top offers itself only on the
  way up, and never over the close.
- **One response.** What a hand touches answers in 0.2s on `--ease-touch`. What
  changes place settles on `--ease-settle`. Do not write a new pair.
- **No trim.** Photographs hang square, without a ring. Actions are words with
  an underline, not boxes; the one in use is lit.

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

The footer is the close. Every page ends on the lone tree at last light, and
the colophon (John 15:13, the wings, elsewhere, fine print, Contact) stands on
the photograph's own black ground with nothing laid over it. Beyond opens on
that photograph, so it closes on plain black. On a phone the header carries the
same four words as the desktop, and a letter for Contact.

## OPSEC and CSP

- No employer or product names in prose, except the cleared Work record
  and resume PDF already approved.
- Banned phrases stay banned.
- Zero em-dashes in public copy, comments, docs, and tests.
- Zero inline `<script>` tags. `script-src 'self'`.
- `Cross-Origin-Resource-Policy: same-origin`.
- Keep `vite.build.cssMinify = 'esbuild'` so `backdrop-filter` survives.

## In Service

The home page keeps one In Service section, one row (two by two on a phone).
The four organizations stay: Global Christian Relief, Restoring Faith, STCH
Ministries, St. Jude. Each keeps John's existing photograph, its name and one
line. No logos, no donation buttons, no badges, and no claims about personal
giving. The register is Matthew 6:1-4: the houses and the artwork, quietly.

## Motion grammar

Phase 2, Draft PR. Shared choreography lives in `src/lib/motion.ts`.

- Reveals travel a short distance on `--ease-reveal`. Stagger steps are 70ms.
- `astro:before-swap` disconnects observers and aborts listeners.
- `prefers-reduced-motion: reduce` is a static path: content is shown, travel
  and decorative motion stop, Lenis stays off.
- The home time-of-day hero still crossfades once after decode, now behind the
  frost. Reduced motion keeps the midday frame. The banner is never removed.
- Home's figures play once, as they are reached (`src/scripts/home-figures.ts`).
- Gallery rooms hang in rows of one height, flush at both ends, in list order
  (`src/utils/hang.ts`).
- Pointer specular writes `--mx` and `--my` through CSSOM. Hover effects stay
  gated to `(hover: hover)`.

## Atmospheric dither

`/beyond/` and `/measured-light/` carry an ultra-low-opacity monochrome dither
on dark section seams. Hero photographs and gallery tiles stay clean. The layer
stands down under reduced motion, reduced transparency, and slow refresh.

## Phase 3 cohesion

Draft PR. Tracks 3A, 3B and 3C sit on the OLED ladder and the Phase 2
motion runtime.

- `/work/public-ledger/evals/` opens on the test itself: seven kinds of
  question, one shown of each with its answer. The scorecard (pass rate,
  family matrix, trend) is folded away until a live run fills it. The Worker
  stays parked.
- A ledger record opens on its place among all of them, then three facts and
  a timeline. Hashes and addresses sit in a disclosure per source.
- Each photograph's page shows its place in the archive by light, with the
  darker and the lighter frame either side.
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
