# SEVA AI: design spec ("cinematic" direction)

Reference: the official site of the game ANANTA (anantagame.com), studied on 2026-12-18. We take its **design language**:
dark cinematic surfaces, huge condensed display type, scroll-driven pinned scenes, a camera-viewfinder HUD, fade-to-black
transitions and a glowing blue call to action. We do **not** copy its logo, characters, artwork, copy or assets; SEVA has
no character art, so its "footage" is its own material: statute text, real benchmark numbers and the live product.

## What the reference does (observed), and where SEVA differs

| Scene | What the reference does | SEVA landing page |
|---|---|---|
| Hero | Full-bleed blue-lit artwork, thin transparent nav, small letter-spaced label, huge condensed date, one glowing button, platform buttons. | **Platform hero**: "EXPERT AI, ON YOUR OWN MACHINE." with a row of four domain buttons (Law, Medicine, Engineering, Finance; Law is Live, the rest Coming soon). The domain cycles by itself every 4.8 s while the hero is on screen (clicking one stops the cycling) and the full-bleed background cross-fades between the four domain artworks in step. A wall of real provision and standard titles from all four domains drifts over the art. Primary **Open the legal assistant**, secondary **See the domains**, then the model chips. |
| Wordmark | Pinned black screen, outlined wordmark lit by a moving spotlight. | Pinned (80% of a screen) outlined **SEVA**, spotlight follows scroll and cursor, then **5,680,000** passages counts up, labelled "Domain 01, passages in the Legal library". Background is a wash of the four domain colours, not black. |
| Domain scenes | One scene per character: full-bleed video, bold headline, name bottom-right with an accent bar. | **Four equal domain scenes**, each a full-bleed animated artwork in the domain colour, a `Domain 0N` kicker with a status pill, the name, a blurb, "what it does" tags, a sources line and the `▍NAME` label bottom-right. **Legal** (01, Live now, unpinned) also has the scripted live demo and the CTA. **Medicine, Engineering, Finance** (02 to 04, Coming soon) share one pinned screen (130% of a screen) where each panel is fully hidden (opacity 0 and visibility hidden) outside its own window: text goes out, then the artwork cross-fades, then the next text comes in, so two labels are never visible together. Text and demo fade out as a scene leaves, so nothing from a scene slides under the nav. |
| Viewfinder gallery | Pinned, vertical scroll moves framed images sideways, REC HUD and ruler. | "How an answer is made": the shared pipeline (question, router, retrieval, rerank, fine-tuned model, documents) with Legal examples, labelled "shown with the Legal domain". REC HUD, PIPELINE label, ruler counting passages considered (5.68M, 50, 5). The pin is capped at 1.35 screens (the track moves faster than the scroll). |
| Location panel | Wide image plus headline. | "Runs on this computer": readout frame (labelled as Legal models) over a hardware artwork (a GPU die with current flowing in along traces), copy about every domain running locally. |
| Milestones | Track with ticks, numbers, cards. | **Benchmarks**, labelled "Legal domain": 521 clean test questions, ROUGE-L and citation F1 per model. |
| Footer | News, partners, legal, Feedback pill. | Platform blurb, stack, GitHub, phone access (QR) when enabled, floating **Ask SEVA** pill. |

### Artworks (drawn in code, no files)

SVG, CSS and a little canvas, so they work offline, have no licence strings and pass the strict CSP. One `DomainArt`
component per domain in `app/frontend/src/landing/art/`, on a 16:9 stage that covers its parent (container query
units), with a shift on portrait screens so the focus stays in view.

- **Legal** (`#4DA3FF`): a lit court colonnade and pediment in perspective with swaying light rays and a slow dolly, a
  balancing scales-of-justice line drawing, drifting pages and statute text in two depths, dust.
- **Medicine** (`#2DD4BF`, pulse `#FF5D6C`): a rotating DNA double helix of glowing dots (canvas), an ECG trace with a
  sweeping bright head, red and white cells and molecules floating at several depths, a honeycomb sheet.
- **Engineering** (`#F5A524`): a blueprint grid, four meshed involute gears (tooth phase computed so they interleave),
  a truss bridge and dimension lines that draw themselves, a circuit with pulses of current, a rotating dial, sparks.
- **Finance** (`#34D399`): candlestick and moving-average charts that draw left to right with a scan line, rising bars,
  a ticker tape, large faint rupee signs, drifting particles.
- **Hardware** (blue): the "runs on this computer" backdrop.

Rules: animate only `transform` and `opacity` where possible (each moving layer is its own element), pause every
animation while the artwork is offscreen (`data-run`, IntersectionObserver; hidden hero layers too), draw one still
frame under `prefers-reduced-motion` (animations are removed, so the base style is the still), text over art always sits
on a scrim (the darkest `--bg` of the domain at 60 to 90%) so contrast stays at 4.5:1 or better.

### Where this improves on the reference

The reference has about 56,000 px of very long pinned scenes, whole screens of near-black between scenes, a nav that
collapses to a lone hamburger, small low-contrast text over imagery, scroll-jacking that ignores keyboard users and a
heavy loading screen. Here: the whole page is about 11 screens on a laptop (every pin is at most 1.5 screens), every
scene has its own colour and artwork (no flat black; a dip toward dark happens only briefly while a scene leaves), the
nav is always a compact bar with section links, a scroll-progress line and the current section underlined (on phones the
links move into the menu, but the progress line and the Open link stay), body text is 15.5 px and up on a scrim, scroll
is native (keyboard, Page Down and Tab work; nav links are real `#hash` anchors that land on each scene's start and
move focus there; loading `/#how` scrolls there), there is no loading screen and offscreen animations do not run.

Behaviour details: the nav is transparent over the hero and a blurred dark bar after it, above every scene (z-index 80);
the REC dot blinks; buttons glow on hover.

## Tokens

**Colour**
- `--void` `#050506` (scene background, true black for fades)
- `--night` `#0E0F12` (app background), `--panel` `#16181D` (sidebar, cards), `--line` `#262A33`
- `--snow` `#F4F6FA` (primary text), `--haze` `#8C93A1` (secondary text)
- `--signal` `#4DA3FF` → `--signal-2` `#8FD0FF` (the glowing CTA gradient, focus rings, active states)
- `--hero-wash`: `#0A1E6B` → `#1D4ED8` → `#050506` radial (the blue-lit hero)
- `--rec` `#FF3B30` (REC dot / live indicator only)
- `--blank` `#F2C14E` (unfilled `[●]` blanks in drafted documents)
- Contrast: every text pair ≥ 4.5:1 on its background.

**Type**
- Display: **Bebas Neue** (OFL, `@fontsource/bebas-neue`), uppercase, for scene headlines, the wordmark, big numbers,
  chat titles. Sizes: 160 / 112 / 72 / 48 px, tight tracking (0.01em).
- Interface and reading: **Inter** (`@fontsource-variable/inter`), 15 px UI, 17 px answers (line-height 1.65, max 68ch),
  `font-variant-numeric: tabular-nums` for timecodes and counters.
- Small spaced labels (the reference's "GLOBAL RELEASE" style) are allowed only in the HUD and the hero label.

**Shape and motion**
- Radii: 4 px controls, 10 px cards; frames in the viewfinder have 1 px `--line` borders and no radius.
- Glow: CTA `box-shadow: 0 0 24px rgb(77 163 255 / .45)`, stronger on hover.
- Motion: GSAP ScrollTrigger scenes on the landing page only; in the app, motion only answers actions (message enters,
  drawer opens, source card expands, streaming cursor). `prefers-reduced-motion`: no pinning or scrubbing, scenes
  stack statically, counters show final values.

## The app screens (`/legal`)

Same language, but calm enough to read legal text for an hour.

- **Top HUD bar** (48 px): left, a status readout: `● READY  Qwen3-VL-4B-Legal` (grey dot), `● LIVE 00:00:12` with the
  blinking `--rec` dot and elapsed time while an answer streams, `● WARMING UP` (amber) while llama-server loads; right,
  export / rename / delete icons and the menu.
- **Sidebar** (`--panel`): SEVA wordmark in Bebas linking to `/`, a glowing **New chat** button, search, chats grouped
  by day; selected chat has a 2 px `--signal` bar on the left (the reference's name accent bar).
- **Empty chat**: centred huge Bebas headline ("ASK THE LAW"), composer under it, then two rows of suggestion cards
  ("Ask" and "Draft"), each a framed tile with a short title and the full question in small text.
- **Messages**: your question as a right-aligned `--panel` bubble; the answer full-width in Inter 17 px; chat title in
  Bebas at the top of the thread.
- **Research steps**: while streaming, a thin ruler under the answer with tick marks (the viewfinder ruler) — one tick
  lights up per step, labels underneath; it collapses into "How this was answered" when done.
- **Authorities**: a right-hand column (≥ 1200 px) of framed source cards, sticky while you scroll: badge (ACT / SC / HC /
  WEB), title in Bebas 22 px, section, a relevance bar instead of the raw rerank score, **Show excerpt**. Under 1200 px they
  become a horizontally scrollable strip under the answer, like the viewfinder gallery.
- **Composer**: dark glass panel (`--panel` at 85% with blur), model chip, glowing round send button that becomes
  **Stop** while streaming.
- **Document card**: a framed A4 thumbnail with a `--signal` rim, blank count as an amber badge, **Fill in details** as
  the main action while blanks remain, then **Download .docx**.
- **Settings and phone access**: right-hand drawer on `--panel`; QR codes on white tiles.
- **Login**: full-screen `--void` with the outlined SEVA wordmark and one password field.
