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
`.section-light` is the same black as everything else (2026-12-27).

## Ink

Three steps of one ivory. The two quieter ones are the first with less light in
it, not a tan and a grey beside it (2026-12-27). No fourth hue.

| Token | Value | Role |
| --- | --- | --- |
| `--ink-1` | `#F4EADE` | Primary cream, titles, lit nav |
| `--ink-2` | `#C4BBB0` | Secondary cream |
| `--ink-3` | `#8F877D` | Mute prose, WCAG AA on OLED and on `#141414` |

Stone `#A89F8C` remains a warm secondary for captions, never a new accent.

## Hairlines

| Token | Value |
| --- | --- |
| `--hairline` | `rgba(244, 234, 222, 0.12)` |
| `--hairline-strong` | `rgba(244, 234, 222, 0.22)` |

Rules are 1px. No drop shadows used as decoration.

## Typography

- Display: EB Garamond, weight 400. No font-light. No bold: what matters is
  lit, not heavier.
- One set of sizes for the whole site, and no page sets its own (John,
  2026-12-29): `--fs-title` names the page, once; `--fs-head` a section, or words
  on a photograph; `--fs-sub` a title inside a section; `--fs-name` the menu and
  a caption's title; 1rem text; `--fs-small` notes. Two faces: EB Garamond and
  IBM Plex Sans. A study's title is the same size as any page's. Type inside a
  drawing is set per width. `tests/type-scale.test.ts` holds this.
- UI: IBM Plex Sans.
- Labels are quiet sentences: IBM Plex Sans, 15px, sentence case, ink-3. No
  small capitals, no tracked mono (round two, 2026-12-26).
- Large figures: EB Garamond with `lining-nums tabular-nums`.
- JetBrains Mono is for things that are code: IDs, hashes, commands.
- Type inside a scaled drawing is set per width, so it reads on a phone.
- The root scales from 16px to 18px, and past a 2250px window with the window,
  so every size grows together. No rule carries its own `vw`.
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

- One piece of glass on a page: Contact, at the close, over the last photograph.
  Rare is what makes it worth touching. The header takes its glass only when
  it is over something.
- Blur `<= 44px`. Saturate `<= 1.85`.
- Never `backdrop-filter: url()`. Never CSS `mask-image: url()`.
- Children of glass need `position: relative` and a z-index.
- Pointer caustics only under `(hover: hover)`.
- All motion freezes under `prefers-reduced-motion`.

## One left edge

Adopted 2026-12-26. The monogram, every page headline, every section and the
footer start on one line. Three tokens in `global.css` define it: `--shell`
(the room, the whole window since Night), `--gutter` (the one margin, 2.8vw) and `--edge`
(where the text starts, for anything that bleeds past the shell). Use
`.shell`, `.container-wide`, `.container-narrow` or `.hero-lockup`; never a
padding of your own. Reading columns keep their measure and hang from the edge.

Each room's verb (making visible, noticing, proving, lifting, rising) is one
italic Garamond word above the headline, `.eyebrow.verb`, not a label.

## The opening

Home only. Night (John, 2026-12-28, chosen over a warm and a blue direction). His
test for it, and for every page: quiet luxury, dark ambition, controlled power.

One black screen (`Stage.astro`, `src/scripts/stage.ts`). The photograph taken
nearest the visitor's own minute comes up by its own light, a lamp from its
middle, a cloud from its brightest edge, the dark around them last. Scrolling
rolls the four bodies of work through the same way; where two meet, the brighter
shows, as in one exposure. The halfway point of a join is a picture in its own
right. Nothing is added to a photograph.

- The index at the lower left says where you are. Point at a name and its
  photograph comes at once; let go, and the page is where it was.
- The menu does not leave while the opening is on screen, and stands in the same
  place on every page.
- `public/js/hour.js` picks the hour before the first picture is asked for, so
  one photograph is fetched, not two. No script, no graphics card or less motion:
  the same screen, standing still.

## Home

Five sections, one thought each: the opening, One light, the archive by its
light, the work as findings, In Service. Say it with the picture first.

- One light is a series, hung at one height. Prints arrive light first. The
  caption's share ("5.0% light") lifts the light out of the frame to prove it.
- The archive is 86 columns of measured tones. Its reading walks once and rests
  on the violet sunset, which left the plates for this place.
- The work is six names and one figure. Point at a name and its finding is
  drawn beside it, from the study's own data or code; the last one stays. A
  phone shows the six names with their sentences.
- In Service is four names and what each one does. No pictures.
- `tests/home-one-light.test.ts` holds every number to its data.

## Showing before saying

Adopted 2026-12-26 for every page. A claim is drawn from the data that proves
it, and the words beside it say what the drawing says.

- **Findings** (`src/utils/findings.ts`, `FindingFigure.astro`): one sentence
  and one figure per study, computed at build. Small on Home, large with the
  names in the drawing on `/work/`, and at the head of a study. No image cards.
- **Study covers** (`StudyCover.astro`): a serif masthead over one photograph,
  and nothing else. All six studies. The body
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

## Less, and better

Adopted 2026-12-27, after John asked for quiet luxury and "more with less". We
measured the first screens of houses, galleries and architects who do it (The
Row, Phoebe Philo, David Zwirner, John Pawson, Axel Vervoordt, Aman): one or two
inks, one to five sizes, a name spelled out in full, words where others put
buttons, and nothing said twice. So:

- **An action is a word** (`.word`). No box, no pill, no arrow. A choice inside a
  study is a word too: quiet until chosen, then lit and underlined.
- **Say it once.** If the drawing says it, the caption does not. If the header
  links to it, the footer does not.
- **One thing at a time.** Home shows six names and one figure, not six figures.
- **The name in full.** John D. Williams in the header; JW only where a phone has
  no room for it.
- **One black.** No grey bands, no panels, no boxes round a figure or a list.
  Rooms are parted by space. A hairline is for a table and nothing else.
- **A cover is one photograph and one title.** The first sentence of the study
  says what it found. No category, no number, no deck.
- **End on one name.** A study closes with the next study, large (`.enf-next`,
  `.onward`). Not a card, a rail and a link back.
- **The wall has no captions.** A photograph's words are on its own page and in
  the viewer. The alternative text stays.
- **Nothing unfinished is on show.** An empty table waits, hidden, until it has
  something to say.
- **Marks wait.** On Work, a company's mark comes when its entry is touched.
- American spelling. No section numbers.
- Before adding, take something away. If a page is better without a thing, the
  thing was the problem.

## One opening

Adopted 2026-12-28 (`.opening` in `global.css`). Photography, Work, About and
Measured Light open the same way: the photograph runs to the top edge, the
menu rests on it, and the title stands in one place, one height, one foot. The
foot keeps its room where a page has nothing to say there, so the title does not
move from room to room. A bright photograph gets
shade under the menu (`.opening__shade`), never a wash. Each comes up once out of
black by its own light, as Home does (`src/scripts/rise.ts`, about two seconds),
and is then the plain photograph: nothing keeps running. Work opens on the ram in
riveted plate, About on a leaf in rain (an upright photograph
does not open a page: hung in the middle of a wide screen it read as awkward,
John, 2026-12-28). Beyond keeps its list; its
line stands level with the last name and never moves.

## Two columns, one middle

Adopted 2026-12-28, after John found Work "very poorly laid out". Words stand
directly under their picture or in the column beside it, and every column starts
on one of two lines: the page's left edge or its middle. Nothing is read across a
gap: no title at one end of a row and its date at the other with nothing between.
Work hangs its six drawings like a wall (one across, two pairs, one across), says
under each what it shows, then the verse on its street, then the record. A list
that only points at things already on the page is cut.

## Captions

Owner, 2026-12-28: photograph titles must not read as AI. Checked against how
photographers title their own work: Sugimoto ("Caribbean Sea, Jamaica, 1980"),
Kenna ("Abandoned Mill, Hebden Bridge, West Yorkshire, England. 1983"), Soth
("Cemetery, Fountain City, WI, 2002"). They name the thing, the place and the
year, and stop. Luxury houses label a product the same way: its name, then its
material. Their brochure copy ("a serene sanctuary") is not a model for us.

- A title is a plain noun: what it is, and where if that is known for certain.
  At most five words.
- No verb of feeling given to weather or light: nothing breathes, bleeds,
  drifts, smolders, thins or emerges. No "lone", "luminous", "ember".
- A note adds a fact the title does not: the place, the date, what stands at
  the edge of the frame. It never says what the picture means.
- Places and dates come from John, a legible sign, or the camera record.
  Otherwise leave them out.

## Hold a photograph

Adopted 2026-12-28 (`src/scripts/hold-light.ts`). The site's one signature.
Press and hold a photograph on its own page or in the viewer and the light under
the hand stays; the rest falls to a trace of itself; move, and the light moves;
let go, and the photograph returns.

- The photograph is never redrawn, filtered or dimmed. A veil of black with
  holes in it is laid over it, only while it is held.
- Nothing asks in words (John, 2026-12-28: "a simpler visual ... icon, symbol").
  A ring with a point in it, a spot meter's mark, stands on a bright and calm
  part of the photograph. Once a visit it presses itself and the picture answers.
  After the visitor has pressed a photograph the ring does not come back until
  the next visit. The mouse pointer is the same ring. The ring stands only on a
  photograph's own page: an opening already shows its light by rising.
- From Zone VII up the highlights are lifted together. One step of them alone
  punches holes in a cloud.
- A click or a tap shows the light for a moment; it does not need to be held.
- A hand on black is given the brightest light the frame has.
- The measured bar beneath a print is the same control: point at a tone, or walk
  it with the arrow keys.
- A finger that moves within 200ms is scrolling. Reduced motion changes at once.
- The openings of Home, Photography, Work and Measured Light answer too. Do not
  add it to a photograph that is a link, or to John's portrait.

## The front room

Adopted 2026-12-28 (`/photography/`, `src/data/front-room.ts`). Three bodies of
work first, then eight to fourteen photographs that stand alone on black, tall ones in pairs, with a title and
nothing else. Each arrives over two seconds by its own light, highlights first and
shadows last (`src/scripts/arrive.ts`); words and links stay quick. The
archive (`/photography/archive/`) is one step behind, and its door is a strip of
it. Old addresses (`?photo=`, `#gallery-`) are passed on.

Each main room closes on its own photograph (`CLOSES` in `Footer.astro`). No
photograph opens or closes two rooms.

## The hour

Adopted 2026-12-28 (roadmap 2, stage 2; `src/data/hours.ts`). Home opens on the
photograph taken nearest the visitor's own minute, whatever the day, and says so
in one line at the foot of the frame: "5:24 pm, Kyoto". The line leads to the
photograph. Fourteen photographs hold the day; nobody is ever more than three
and a half hours from one. (Marclay's *The Clock* keeps the viewer's own time
for twenty-four hours; Uta Barth photographed one wall at the Getty every five
minutes from daybreak to dusk.)

- 7r52326, 1:35 pm, is in the markup: the first paint, and the page without
  script, with reduced motion, and for a visitor who asked to save data.
- The hour changes behind the frost, once per page life, phones included. If
  the photograph cannot be fetched the first one stays and keeps its own hour.
- Only a trusted clock may hang here. The Fuji kept Texas summer time through
  the winter of 2025 and 2026, so an hour comes off those files; exported files
  carry the date of the export and are not used.
- Two upright photographs show their middle in a wide window. Never a crop on
  the photograph's own page or on a wall.
- Each photograph gets only the shade its own text needs (`home.css`), measured
  at 4.5:1. Adding one means measuring it.
- Not explained anywhere on the page. A visitor who notices, notices.

## A body of work

Adopted 2026-12-28 (roadmap 2; `src/data/bodies.ts`, `BodyOfWork.astro`). The
photographers John measures himself against show their work as named, dated,
finite sets: Kander numbers every work "of N", Van der Molen shows seventeen one
at a time, Hido's House Hunting is complete at twenty-six. A mixed room of good pictures is a
portfolio; a set with a name is a position.

- A name, a place, a date, and one to three plain sentences. Six to about
  twenty-four photographs, one subject, one light.
- The minute is the title. Every photograph carries the time it was taken, and
  a body hangs in the order of the clock, whatever the day. (On Kawara titled a
  life's work this way.) Its page has the plain title.
- The opening photograph is not hung a second time.
- The room takes its color from the photograph in it: two very quiet pools on
  the ground, never over a photograph, changing over two seconds. This is the
  only gradient the photographs are given, and it is always their own. A grain
  of a level or two lies in the pools and nowhere else, so they do not break
  into rings.
- The hours stand at the right edge on a wide screen: a hairline from the first
  minute to the last, a mark where each photograph falls. Not on a phone.
- The arrow keys walk. A door's photograph crosses over and becomes the opening
  behind it.
- Black Sky ends on its proof: the untouched recording and the print, laid over
  one another exactly, the sky going from blue to black as the page moves.
- Nothing upscaled or altered by a generator, no photograph of another artist's
  work, no friend's face without their leave.

## Beyond is a list

`/beyond/` is one photograph and five names (`src/data/beyond.ts`). Point at a
name and its photograph takes the wall; go to it and the study opens on a page
of its own. No canvas, no video, no control, sixty words at most (locked in
`tests/build.test.ts`). On a phone the five photographs hang one under another,
in the open.

Why: the version before it had a turning field of points, three kinds of glass
and a title lit into the sky. John, 2026-12-27: "ostentatious and loud". The
same day we read the sites of sixteen working photographers (Kawauchi, van der
Molen, Wu, Kenna, Sugimoto, Harvey, Schutmaat, Carter and others). None used a
canvas or an effect. What they share is the rule here:

- One photograph at a time, whole, at its own shape, and still.
- Names, not descriptions. Half of the front pages say fewer than sixty words.
- The making has a room of its own, one step in, for whoever asks.
- The skill is in the photograph. If a visitor notices the page, take
  something away.

An effect may stay in a study when it is the subject of the study. It never
opens a page.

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
- Home crossfades once to the visitor's hour after decode, behind the frost.
  Reduced motion keeps the first photograph. The banner is never removed.
- Home's figures play once, as they are reached (`src/scripts/home-figures.ts`).
- Gallery rooms hang in rows of one height, flush at both ends, in list order
  (`src/utils/hang.ts`).
- Pointer specular writes `--mx` and `--my` through CSSOM. Hover effects stay
  gated to `(hover: hover)`.

## Atmospheric dither

`/beyond/` and `/measured-light/` carry an ultra-low-opacity monochrome dither
on dark section seams. Hero photographs and gallery tiles stay clean. The layer
stands down under reduced motion, reduced transparency, and slow refresh.

## Summer

The site by day (John, 2026-12-28: "American nostalgia, prep/polo, high class"). It
stands at `/summer/` and takes the site's place from Memorial Day to Labor Day.

- Night turned over: Night's ivory ink is the paper, its black is the ink. Same
  typefaces, same type scale, same words. No new color.
- One finish on every photograph (`~/hold/r3/fin.py`, one entry per print in
  `prints.py`): the camera's roll and pitch are measured from the lines in the
  picture and turned back, distractions are cropped away, then light and the one
  grade (ivy greens, slate blues, warm whites, soft blacks; half of it where a blue
  sky is the subject). A print that has not been through it does not hang.
  (John, 2026-12-30: "automatically straightening them and adjusting them for perfection".)
- A label is a title and a year. A year comes from the file, never from a guess.
- Upright and wide by turns, and an upright hangs whole. One photograph on a page
  may leave the margins and fill the window.
- An opening photograph is wide, sharp and of a kept place, and fills its wall
  (John, 2026-12-29, on the lawn: "this is a great job").
- One photograph, one place in all of Summer. A test holds it. The red field
  closes Home only; the other pages end on the paper.
- Words keep to the left column: the page's name with its line under it, the
  names at the foot. On About each photograph has its words beside it. Under a
  photograph stands only its label.
- Two distances and no others: `--room` between rooms, `--rows` between the rows
  of one room (John, 2026-12-30: "spacing is completely bizarre here").
- What he does is said once. A claim keeps its proof beside it.
- Never on Summer: other artists' work, faces of friends or children, enlarged
  files whose detail was invented.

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
- The six `/work/*` studies share metadata plates and one way on. Cleared copy
  stays.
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
