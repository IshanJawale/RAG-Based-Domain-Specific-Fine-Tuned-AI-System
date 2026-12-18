# UI upgrade plan

The Streamlit UI was replaced by `app/server.py` and `app/web/` on the `feat/web-ui` branch. The rewrite kept every
feature but made two mistakes:

1. **The landing page was dropped.** The old `app/app_pages/home.py` had a hero, a stats strip, the phone QR code and
   four domain cards (Legal live; Medicine, Engineering and Finance marked "Coming soon"). The rewrite folded the
   domains into a small dropdown in the sidebar, so the app now opens straight into the legal chat.
2. **It looks like a plain document, not a product.** Seen at 1536×864 (the laptop's resolution) it has no logo, one
   flat background colour, the same serif for every button and label, an empty right third of the screen, and
   suggestions that are just lines of text between rules.

The points below fix both, in order of priority. File references are to the current code.

---

## P0: rebuild the front end in TypeScript

The current front end is about 1,500 lines of untyped JavaScript in `app/web/js/` (13 ES modules that build the page
by hand with `document.createElement`). Every new feature in this plan would add to that, so rebuild it as a typed
component app first and do the redesign inside it. Node 24 and npm 11 are already installed on this PC.

- [ ] **Stack (recommended):** **React 19 + TypeScript + Vite**, styled with **Tailwind CSS v4**, using **shadcn/ui**
  components (built on Radix, so dialogs, menus, drawers, tooltips and tabs are accessible and keyboard-friendly
  out of the box) and **lucide-react** icons. It has the largest ecosystem and the most ready-made chat components.
  The lighter alternative is SvelteKit with TypeScript; pick one and don't mix.
- [ ] **Where it lives:** a new `app/frontend/` folder (`package.json`, `tsconfig.json`, `vite.config.ts`, `src/`).
  `npm run build` writes to `app/web/dist/`, and `app/server.py` serves that folder instead of `app/web/`
  (change the `Mount("/", WebFiles(directory=WEB_DIR, ...))` line). Commit the source, not `node_modules`. Decide
  whether to commit `dist/` too, so that people who only run the app don't need Node; recommended yes, rebuilt
  by a `npm run build` step in `setup.sh`.
- [ ] **Dev workflow:** `npm run dev` on port 5173 with a Vite proxy for `/api` to `http://localhost:8501`, so the
  page hot-reloads while the Python server (real or `SEVA_FAKE_BACKEND=1`) keeps running. Document it in `README.md`.
- [ ] **TypeScript strict mode** (`"strict": true`, `noUncheckedIndexedAccess`), ESLint (typescript-eslint, react-hooks,
  jsx-a11y) and Prettier. `npm run check` runs `tsc --noEmit` and ESLint; it must pass before merging.
- [ ] **Typed API contract.** Write the types once in `src/api/types.ts`: `Status`, `ChatSummary`, `Chat`, `Message`,
  `Source`, `Routing`, `DocumentInfo`, `Settings`, `PhoneLink`, and the streaming events as a discriminated union:
  `type AskEvent = {type:'chat'} | {type:'step'} | {type:'phase'} | {type:'token'} | {type:'replace'} | {type:'done'}
  | {type:'error'}` with their fields taken from `app/server.py`. Validate responses at runtime with **zod** so a
  backend change fails loudly instead of rendering `undefined`. Optionally have the server expose the same shapes as
  Pydantic models and generate the TypeScript from them, so the two cannot drift.
- [ ] **API client** in `src/api/client.ts`: one `fetch` wrapper that sends JSON, handles 401 (shows the login
  screen) and 403/415/429 with readable messages; `askStream(question, settings, signal)` as an async generator that
  reads the NDJSON body line by line and yields `AskEvent`s, with an `AbortController` for the Stop button.
- [ ] **Data and state:** **TanStack Query** for server data (status, chat list, a chat, phone links) with cache
  invalidation after rename, delete or a new answer; a small **Zustand** store for UI state (sidebar open, theme,
  settings, the answer currently streaming). The streaming answer must live in the store keyed by chat id, so
  switching chats mid-answer and coming back shows it still growing (this fixes a known bug in the current UI).
- [ ] **Routing:** **React Router** (or TanStack Router): `/` landing page, `/legal` new chat, `/legal/:chatId` a
  chat. The server returns `index.html` for these paths so a refresh works (add a catch-all route before the static
  mount in `app/server.py`).
- [ ] **Markdown and safety:** render answers with **react-markdown + remark-gfm + rehype-sanitize** (no
  `dangerouslySetInnerHTML`). This replaces the vendored `marked` and DOMPurify. Make citation markers like `[2]`
  custom components that link to the matching source card.
- [ ] **Keep the security guarantees:** the build must work under the existing Content-Security-Policy in
  `app/server.py` (`script-src 'self'`, `style-src 'self'`): no inline scripts, no inline `style` attributes from
  libraries that need `'unsafe-inline'` (check Radix/shadcn output), no CDN. Fonts are bundled with
  `@fontsource` packages so the app still works offline. The login, cookie and origin checks stay in the server
  and are untouched.
- [ ] **Component layout (`src/`):** `api/`, `routes/` (`Landing.tsx`, `Chat.tsx`), `components/` (`Sidebar`,
  `ChatList`, `Composer`, `Message`, `AnswerSteps`, `SourceCard`, `DocumentCard`, `DocumentPreview`, `FillForm`,
  `SettingsDrawer`, `PhonePanel`, `LoginScreen`, `ModelPill`, `ThemeToggle`), `ui/` (shadcn primitives), `lib/`
  (formatting dates in Indian style, `INR` amounts, section numbers), `stores/`, `styles/`.
- [ ] **Tests:** **Vitest + React Testing Library** for the stream parser, the zod schemas and key components
  (Composer, SourceCard, FillForm); **Playwright** end-to-end against `SEVA_FAKE_BACKEND=1` covering: landing →
  open legal → ask → streamed answer with sources → open a source → draft a document → preview → fill → download →
  rename and delete the chat → dark theme → 390 px phone layout. Playwright also takes the review screenshots.
- [ ] **Performance budget:** first load under 300 KB of JavaScript gzipped (code-split the document preview and
  settings), first paint under 1 s on this laptop, and streaming at 90+ tokens/s with no dropped frames (batch token
  updates with `requestAnimationFrame` instead of re-rendering on every token).
- [ ] **Remove the old front end** (`app/web/js/`, `app/web/vendor/`, `app/web/index.html`) only after the Playwright
  suite passes on the new one.

## P0: bring the landing page back

- [ ] **Routes.** `/` shows the landing page; `/legal` (and `/legal?chat=<id>`) shows the chat. The **SEVA AI** wordmark
  in the sidebar and the domain switcher both link back to `/`. Deep links to `/?chat=<id>` should redirect to
  `/legal?chat=<id>` so old links keep working. Add the route in `app/server.py` (serve the same `index.html` for both
  and let `main.js` choose the view from `location.pathname`) rather than writing a second HTML file.
- [ ] **Hero.** A one-line promise ("Domain-adapted AI on your own hardware"), one short sentence under it, and a
  "Runs locally, no data leaves this computer" badge. Primary button: **Open the legal assistant**.
- [ ] **Stats strip.** The four figures the old page had, built from real data (not hard-coded) where possible:
  indexed passages (5.68M, from the LanceDB tables via `/api/status`), statutory sections (128K), share of weights
  fine-tuned (0.7%), peak VRAM of the 8B model (5.96 GB). Add one figure from the v2 results: citation F1 81 vs 56
  for the base model.
- [ ] **Domain cards.** Legal (Available, opens `/legal`), Medicine, Engineering, Finance (Coming soon, disabled), each
  with an icon, a two-line description and tags. Copy the descriptions from `git show 114759e:app/app_pages/home.py`.
  Two columns on a laptop, one on a phone.
- [ ] **Phone access** on the landing page as well as in the sidebar: the QR code and the Wi-Fi link, shown only when
  `/api/phone` returns links.
- [ ] **Footer.** One line naming the stack (Qwen3-VL, RS-LoRA, LanceDB, cross-encoder reranking) and a link to the
  GitHub repo.

## P0: give it a visual identity

- [ ] **Logo.** A small SVG mark (for example a stylised scale or a seal) next to the wordmark, reused as the favicon
  (`app/web/favicon.svg`) and on the landing hero.
- [ ] **Palette.** Today the dark theme is one navy (`#171A26`) with a faint violet accent, and the light theme is
  near-white with the same violet. Pick a palette with real contrast between surfaces: a background, a raised
  surface for the sidebar and cards, a strong primary for buttons, and a second accent for status (Available,
  sources, blanks). Write it as tokens in the `:root` block of `app/web/css/app.css`. Check every text/background pair
  for WCAG AA (4.5:1) in both themes.
- [ ] **Default theme.** The app follows the OS theme, so on this laptop it opens dark although the design was
  reviewed in light. Decide on one default (light is the safer one for long legal text) and keep the toggle.
- [ ] **Two typefaces with clear roles.** Today Alegreya (serif) is used for nearly everything, including the chat
  list, chips and buttons, which is why it reads like a Word file. Use a sans-serif for all interface text (sidebar,
  buttons, chips, labels, settings) and keep the serif only for answer text and headings inside answers. Set a type
  scale (for example 14 / 16 / 18 / 22 / 30 / 44 px) and use it everywhere instead of ad-hoc `rem` values.
- [ ] **Shape and depth.** One radius for small controls and a larger one for cards and the composer; a subtle
  shadow only on things that float (composer, menus, drawers, document card). Today everything is a hairline box.

## P1: chat screen

- [ ] **Empty state.** Centre it on the screen instead of leaving the right third empty. Replace the five ruled lines
  with a grid of 4–6 suggestion cards, each with an icon, a short title ("Anticipatory bail", "Cheque bounce",
  "Draft a legal notice") and the full question on hover or below in smaller text. Separate "Ask" from "Draft"
  examples, since drafting produces a Word file.
- [ ] **Composer.** Bigger and more obvious: a clear focus ring, a visible send button (today it is a pale square at
  35% opacity when empty), an attach/clear control if useful, and the model chip opening the model menu. Keep
  "Enter to send" as a small hint.
- [ ] **Messages.** Make it obvious who is speaking: the question as a right-aligned or tinted bubble, the answer on
  the page surface with a small SEVA avatar. Add actions under each answer: copy, regenerate, export, and thumbs up
  or down (store it in the chat JSON for later evaluation).
- [ ] **Research steps while streaming.** Show the steps ("Analysing query intent", "Searching Acts…", "Reranking")
  as a compact progress list with a spinner on the current step and ticks on finished ones. Collapse it into
  "How this was answered" when the answer is done.
- [ ] **Authorities.** Keep the margin-note idea, but style each source as a small card: a coloured badge for the type
  (Act, Supreme Court, High Court, Web), the title, the section or citation, and **Show excerpt**. Replace the raw
  "Rerank score 6.41" with a relevance bar or hide it behind a details toggle. Make the margin column sticky so the
  sources stay in view while you read a long answer. Clicking a source number like [2] in the answer should
  highlight the matching card.
- [ ] **Document card.** Show a real thumbnail of the first page of the `.docx` (render it once on the server) instead
  of the drawn lines, with the blank count as a warning badge and **Fill in details** as the main action until the
  blanks are filled.
- [ ] **Header.** Show the model in use and its state (warming up, ready, generating) as a pill, so the 3–5 s
  llama-server warm-up does not look like a hang. Show the HPC GPU there when the HPC model is selected.

## P1: sidebar

- [ ] Wordmark with logo at the top, linking to `/`.
- [ ] **New chat** as a primary button with a plus icon.
- [ ] A search box for chats once there are more than about eight.
- [ ] Chat rows: one line of title with a tooltip for the full title, clearer hover and selected states, and the
  menu (rename, delete, export) visible on hover. Group labels (Today, Previous 7 days, Older) in small sans text.
- [ ] Move **Clear all chats** into Settings, behind a confirmation, instead of sitting in the chat list.
- [ ] Collapse the sidebar to icons on narrower laptop screens (under about 1100 px).

## P1: make it good to use

These are about how the app behaves, not how it looks. Each one removes a moment where a user would be stuck,
confused or lose work.

- [ ] **Stop and edit.** A Stop button while an answer streams (aborts the request), and **Edit** on your last question
  to change it and ask again, replacing the old answer.
- [ ] **Never lose typing.** Keep the unsent text in the composer per chat (in `localStorage`), so switching chats or
  refreshing does not wipe a long question.
- [ ] **Undo instead of "Are you sure?"** Deleting a chat removes it at once and shows a toast with **Undo** for
  about 6 seconds; only **Clear all chats** asks for confirmation.
- [ ] **Clear waiting states.** When the model is warming up, say so ("Loading the 4B model onto the GPU, about
  5 s"); while searching, show which step is running; if an answer takes over 30 s, say why (a long answer, the HPC
  queue) instead of a frozen screen.
- [ ] **Errors that tell you what to do.** "llama-server is not running. Start it with … or pick another model" with
  a **Retry** button and a **Switch model** button, rather than a generic failure.
- [ ] **Sources you can check quickly.** Hovering or tapping `[2]` in the answer shows the source's excerpt in a
  popover; **Open full text** shows the whole section or judgment passage in a side panel with the matching sentence
  highlighted.
- [ ] **Copy that is useful.** Copy an answer as plain text or as Markdown, and **Copy citation** on each source
  (for example "Section 482, Bharatiya Nagarik Suraksha Sanhita, 2023").
- [ ] **Drafting guidance.** When a request looks like a drafting request, show a small hint of what details make a
  better document (names, addresses, dates, amounts). After drafting, list the remaining blanks and open
  **Fill in details** straight on the first one.
- [ ] **Settings in plain language.** Each option says what it changes ("Web search: also look up recent news and
  amendments online; off keeps everything on this computer"). Show the current model and web-search state in the
  composer so you never need to open Settings to know them.
- [ ] **Keyboard first.** Shortcuts listed in a `?` dialog; every action reachable by keyboard; focus returns to the
  composer after sending.
- [ ] **Accessible by default:** WCAG AA contrast, visible focus, labels on every icon button, the streaming answer in
  an `aria-live="polite"` region (announced once per paragraph, not per token), and the whole app usable at 200%
  zoom.
- [ ] **First-run tour.** On the first visit, three short tips (ask a question, read the sources, draft a document)
  that can be dismissed for good.
- [ ] **Hindi later.** Keep all interface strings in one file (`src/lib/strings.ts`) so a Hindi version can be added
  without touching components.

## P2: polish

- [ ] **Motion.** One entrance animation on the landing page and a short fade for new messages; nothing else moves on
  its own. Respect `prefers-reduced-motion`.
- [ ] **Loading and errors.** Skeletons for the chat list and the authorities while they load; errors say what went
  wrong and what to do ("llama-server did not start: check `tools/llama.cpp`"), with a Retry button.
- [ ] **Toasts** for copy, rename, delete and document saved.
- [ ] **Keyboard.** `Ctrl+K` for a new chat, `Ctrl+/` to focus the composer, `Esc` to stop generating.
- [ ] **Stop button.** While an answer streams, the send button becomes **Stop**.
- [ ] **Mobile (390 px).** Landing cards stacked, the composer fixed at the bottom with safe-area padding, sources as
  a bottom sheet instead of a long section under the answer.
- [ ] **Print / export.** A print stylesheet so an answer with its sources prints cleanly.

## How to do it

1. **Design first, then build.** Make two or three static mock-ups of the landing page and the chat screen using the
   fake backend (`SEVA_FAKE_BACKEND=1 TUNNEL=none python app/server.py --port 8510`) and pick one before changing
   the real CSS.
2. **Keep the backend as it is.** The new front end lives in `app/frontend/` and builds into `app/web/dist/`. The
   server changes only in which folder it serves and a catch-all route for `/legal/...`; the API in `app/server.py`
   and the pipeline in `src/` stay the same. Build the TypeScript app and the redesign together, so the design is
   done once, in components, rather than first in the old JavaScript.
3. **Review with screenshots** at 1536×864 and 1440×900 in light and dark, and at 390 px wide, before calling it done:
   the landing page, the empty chat, a streamed answer with five sources, a drafted document, Settings and the phone
   panel.
4. **Acceptance:** no horizontal overflow at 360 px, text contrast AA in both themes, keyboard focus visible
   everywhere, `npm run check` and the Vitest and Playwright suites green, and the existing server checks still pass
   (cross-site writes 403, document path tricks 404, the CSP header present, no CSP violations in the browser
   console).
