# SEVA AI: design spec ("cinematic" direction)

Reference: the official site of the game ANANTA (anantagame.com), studied on 2026-12-18. We take its **design language**:
dark cinematic surfaces, huge condensed display type, scroll-driven pinned scenes, a camera-viewfinder HUD, fade-to-black
transitions and a glowing blue call to action. We do **not** copy its logo, characters, artwork, copy or assets; SEVA has
no character art, so its "footage" is its own material: statute text, real benchmark numbers and the live product.

## What the reference does (observed)

| Scene | What happens | SEVA equivalent |
|---|---|---|
| Hero | Full-bleed blue-lit artwork; a thin transparent top nav (logo, links, icons); a small letter-spaced label above a huge condensed date; one glowing light-blue button and a grid of platform buttons. | Hero over a slowly drifting wall of real Act and section titles, tinted blue. Small spaced label, huge condensed headline, glowing **Open the legal assistant** button, a grid of model chips (4B Legal, 8B Legal, HPC, Gemini) in place of the platform buttons. |
| Wordmark | Pinned black screen; a giant **outlined** wordmark is lit by a soft spotlight that moves as you scroll; then a solid white date and a row of platform logos fade in over it. | Giant outlined **SEVA** lit by a spotlight that follows scroll (and the cursor); then **5,680,000** passages counts up, with "Acts · Supreme Court · High Courts" under it. |
| Character scenes | Full-bleed video; a big bold two-line headline with a short paragraph; the character's name bottom-right with a thin vertical accent bar in front of it. | One scene per domain. **Legal** (available): a live, auto-playing demo of a question being typed and the answer streaming with citation cards; headline like "Bail? Notice? Ask first."; label `▍LEGAL`. Medicine, Engineering, Finance: darker scenes labelled "Coming soon". |
| Viewfinder gallery | Pinned; vertical scroll moves a row of framed images sideways; a HUD frames it: blinking red REC dot and running timecode top-left, a label top-right, a ruler with tick marks and a moving counter along the bottom. | "How an answer is made": cards for Question → Router → Retrieval (LanceDB) → Rerank (cross-encoder) → Fine-tuned Qwen3-VL → Word draft, moved sideways by scroll. HUD: REC dot + timecode, top-right label "PIPELINE", bottom ruler whose counter counts passages considered (e.g. 5.68M → 50 → 5). |
| Location panel | Wide image on the left, big headline + paragraph on the right, everything fades to black between scenes. | "Runs on this computer": a panel with VRAM 5.96 GB, ~91 tokens/s, 0.7% of weights fine-tuned; fade-to-black transitions between all scenes. |
| Milestones | A long progress track with tick marks, big blue numbers above, reward cards below, a CTA under it. | **Benchmarks** track: Base 4B 21.7 → old adapter 28.0 → v2 4B **58.4** ROUGE-L, with citation F1 55.8 → **81.1** on 521 clean test questions; cards for each model. |
| Footer | News list, partner links, legal, platform icons; floating "Feedback" pill bottom-right. | Phone access (QR + Wi-Fi link), stack line, GitHub link; floating pill bottom-right: **Ask SEVA** (opens the app). |

Behaviour details seen: the top nav collapses to a single hamburger icon after the hero; section-to-section transitions
fade through black; the REC dot blinks; buttons glow on hover; scenes are 100vh and pinned while their content animates.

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
