# Finance corpus downloader: progress record and next steps

Paused on **2026-12-18 at about 12:05 IST**. The user asked to stop it for now. Work began at about 11:20 IST.

**Status in one line:** the downloader is written and compiles, but it has never been run. There is no manifest and
nothing has been downloaded.

## 1. What the user asked for

Build the corpus for SEVA's next domain, Finance (Indian tax and compliance).

**Download:**
- the core set: Income-tax Act 2025 and Rules, CBDT, CBIC GST, GST AAR/AAAR, RBI Master Directions and Master
  Circulars, SEBI legal documents, MCA;
- the optional set: all RBI notifications since 2004, and SEBI enforcement orders.

**Do not download** ITAT orders.

**Running:** in the background, with progress the user can track: `data/finance_raw/PROGRESS.md` and `status.py`.

**Estimated size:** 20–40 GB of raw files. D: had about 145 GB free.

**Estimated time:** 8–12 hours once it starts. SEBI and RBI take longest, at one request per second each.

## 2. What exists now

All the code is in `scripts/finance_download/`. It is committed on `feat/web-ui`, untested.
`data/` is git-ignored, so the downloads are never committed.

| File | Lines (approx.) | What it does |
|---|---|---|
| `core.py` | 590 | Shared plumbing: paths and constants, the SQLite `Manifest`, and the polite `Fetcher`. The fetcher waits at least 1 s between requests to each host, retries on 429/5xx with backoff, honours robots.txt, and raises `BlockedError` when it sees a bot-protection page. It also checks that `.pdf` files really start with `%PDF`, records sha256, size and content type, writes via a `.part` file, and stops if D: drops below 40 GB free. A `Context` object gives source modules `add`, `inline`, `dest_path`, `store_bytes`, `finalize_download` and `check_stop`. |
| `engine.py` | 250 | Runs everything. A `SourceRunner` per source runs the listing crawl and the download loop in parallel threads. A `Downloader` starts the runners, rewrites `PROGRESS.md` every 60 s, and handles stop requests and the disk guard. It has two generic download handlers: plain files, and `b64_json` (the CBIC API returns PDFs as base64 inside JSON). |
| `report.py` | 150 | Builds the progress table (per source: status, found, downloaded, failed, GB, rate, ETA, last error, plus totals and free disk space). Checks whether the downloader is alive, by PID and by a heartbeat in the manifest. |
| `run.py` | 100 | Command line (see below). |
| `status.py` | 40 | Prints the progress table from the manifest, whether or not the downloader is running. |
| `requirements.txt` | — | `requests`, `beautifulsoup4`, `lxml`, `truststore`, all installed in `.venv`. `truststore` makes Python use the Windows certificate store, because several government sites send incomplete certificate chains. |
| `sources/*.py` | 30–200 each | One module per source, described in section 3. |

**Command line, as written but untested:**
- `run.py` runs everything and resumes automatically.
- `run.py --detach` starts a hidden background process.
- `run.py --source rbi,sebi` runs only some sources.
- `run.py --source rbi --limit 20` takes a sample into `data/finance_raw_sample/`, with its own manifest.
- `run.py --discover-only` crawls the listings and downloads nothing.
- `run.py --rediscover` re-crawls the listings.
- `run.py --stop` writes a `STOP` file and waits for a clean exit.
- `status.py [--data-dir ...]` prints the progress table.

**Files on disk:**
- `data/finance_raw/logs/` exists but is empty.
- There is no `manifest.sqlite`, `PROGRESS.md` or `downloader.pid` yet.

**Throwaway probes** in the session scratchpad: `probe.py`, `probe2.py`, `links.py` and `ctx.py`, plus saved copies of
the CBIC and Income-tax site pages and scripts (`cbic_index.html`, `cbic_main.js`, `cbic_sitemap.txt`,
`tax_main.js`, `tax_vendor.js`). They were used to work out each site's structure. None of them is needed.

**Checks run when it was stopped:**
- every `.py` file compiles;
- `run.py --help` works;
- `status.py` correctly says "the downloader has not been started yet".

**Not run yet:** any source module, the engine, or a sample download. The worker's last command had failed on a shell
quoting error, just before its first sample run.

## 3. What was found about each source, and the plan for it

Endpoints and findings were probed on 2026-12-18.

| Source module | Site | Finding | Approach in the code | Status |
|---|---|---|---|---|
| `itax` | incometaxindia.gov.in (CBDT circulars and notifications, Income-tax Act and Rules) | Akamai bot protection returns **HTTP 403 "Access Denied" to every non-browser request**, including robots.txt and the home page. | Not evaded, per the rules. The module probes once and marks the source `blocked`; if access ever opens, it raises `NotImplementedError` so a crawler can be written. The **Act texts come from India Code** instead (below). | Blocked. CBDT circulars and notifications have **no source yet**. |
| `mca` | mca.gov.in (Companies Act rules, notifications, circulars, LLP) | Same Akamai 403. The bare host's certificate chain also doesn't validate. | Same as `itax`. The Companies Act and LLP Act **texts come from India Code**. | Blocked. MCA rules, notifications and circulars have **no source yet**. |
| `indiacode` | indiacode.gov.in (official Legislative Department repository) | A public DSpace REST API at `/server/api/...`. robots.txt returns HTTP 500 (the Angular shell), so the site publishes no rules. | For about 40 finance Acts, listed in `ACTS` (the Income-tax Acts 1961 and 2025, Finance Acts 2024–26, GST Acts, Customs, Companies, LLP, IBC, SEBI, SCRA, Depositories, RBI, BR Act, FEMA, PMLA, PSS, NI, SARFAESI, RDB, Insurance, IRDA, Stamp, CICRA, …): look up the title, then download the original PDF and the extracted text. Titles India Code doesn't have are logged in the source's message. | Written, untested. |
| `cbic` | **taxinformation.cbic.gov.in** (CBIC's Tax Information Portal) | **cbic-gst.gov.in no longer hosts the GST legislation**; it is now the ACES archive. The legal texts moved to an Angular app with a public JSON API. robots.txt only disallows `/api/account`, `/api/users` and `/management`. GST's tax id is `1000001`. | Endpoints: `cbic-act-msts`, `cbic-rule-msts`, `cbic-form-msts`, `cbic-notification-msts/fetchNotificationByCategory/1000001/<cat>` (8 categories: Central, Integrated, UT and Compensation Cess, each with and without Rate), `cbic-circular-msts/fetchAllCircularsByTaxId/1000001`, `cbic-instruction-msts` and `cbic-order-msts`. Downloads come as base64 PDF inside JSON, in English. It also saves each Act's section-by-section text as JSON, which suits section-level chunking. | Written, untested. |
| `gstcouncil` | gstcouncil.gov.in | The **AAR listing** (`/authority-for-advance-ruling?page=N`, about 320 pages of 10) has **no PDF links**, only a summary table: applicant, state, question, order number and date, section. The **AAAR listing** (`/appellate-orders?page=N`) has PDFs. `/advance-rulings` links two overview PDFs. | Each AAR row is saved as a small `.txt` summary; AAAR order PDFs plus summaries are downloaded; so are the overview PDFs. Each listing keeps a page cursor so it can resume. | Written, untested. **The full AAR texts are not available here**: about 3,200 rulings would be summaries only (see 4.3). |
| `rbi` | rbi.org.in + rbidocs.rbi.org.in | Master Directions list: `BS_ViewMasterDirections.aspx`. Master Circulars: `BS_ViewMasterCirculardetails.aspx?did=N`, one page per department. **Every notification** has a sequential page `NotificationUser.aspx?Id=N`, about 13,800 since 2004. | Downloads the list pages, then **sweeps the notification Ids 1, 2, 3, …** with a resume cursor: it saves each notice's PDF and the page's text as HTML, so notices without a PDF are still captured. It stops after 200 empty Ids in a row past Id 13,780. | Written, untested. |
| `sebi` | sebi.gov.in | Listings come from `HomeAction.do?doListing=yes&sid=S&ssid=N&smid=0`. Long ones page through the page's own AJAX endpoint `/sebiweb/ajax/home/getnewslistinfo.jsp` (POST, 25 rows a page). Each row links to a PDF or to a detail page that embeds the PDF in an iframe. `/js` is disallowed by robots.txt, so it is never fetched. | 13 listings: Acts, Rules, Regulations, General Orders, Guidelines, Master Circulars, Circulars, Advisory/Guidance, Gazette Notifications, Guidance Notes, Informal Guidance, Insider-trading Clarifications, and **Enforcement Orders**. SAT appeals are split into their own category. The `sebi_page` handler pulls the PDF out of a detail page, or saves the page's HTML if it has substantial text. **Left out by design:** "Orders that could not be served", "Unserved summons/notices", "Recovery proceedings" and "Auction notices", about 25k mostly tiny demand notices. | Written, untested. |

**Data layout:**
- Files go to `data/finance_raw/<source>/<category>/<year>/<file>`.
- The manifest is `data/finance_raw/manifest.sqlite`. For each file it keeps the source, category, title, number,
  date, page URL, file URL, status, attempts, error, path, sha256, bytes, content type and download time. It also
  keeps per-source state and resume cursors.
- Logs go to `data/finance_raw/logs/<source>.log` and `run.out`.

## 4. What to do next, in order

### 4.1 Test it on samples (about 30–60 min)
Run each source on a small sample, one at a time, and fix the parsers:
```
cd scripts/finance_download
../../.venv/Scripts/python.exe run.py --source indiacode --limit 10
../../.venv/Scripts/python.exe run.py --source cbic --limit 20
../../.venv/Scripts/python.exe run.py --source gstcouncil --limit 20
../../.venv/Scripts/python.exe run.py --source rbi --limit 20
../../.venv/Scripts/python.exe run.py --source sebi --limit 20
../../.venv/Scripts/python.exe run.py --source itax,mca --limit 1      # expect: blocked
../../.venv/Scripts/python.exe status.py --data-dir ../../data/finance_raw_sample
```
For each source, check:
- whether the listing crawl finds rows;
- 3 sample manifest rows, with sensible title, number, date and category;
- that the downloaded files open (PDFs start with `%PDF`; HTML and text files are readable).

Check especially:
- CBIC's base64 handler (`engine.handle_b64_json`);
- SEBI's AJAX paging: page 2 should return different rows from page 1;
- the RBI notification parser on an old Id (around 100) and a recent one (around 13,700);
- India Code title matching, and the list of Acts it couldn't find.

Then delete `data/finance_raw_sample/`.

### 4.2 Start the full run in the background
```
../../.venv/Scripts/python.exe run.py --detach
../../.venv/Scripts/python.exe status.py
```
Then:
- check that `data/finance_raw/PROGRESS.md` updates every minute and `downloader.pid` is alive;
- keep the PC awake and on power. If it sleeps, `run.py` resumes where it left off;
- stop with `run.py --stop`.

### 4.3 Fill the gaps left by blocked or summary-only sources
- **CBDT circulars and notifications** (incometaxindia.gov.in is blocked). Look for an official mirror:
  - the e-Gazette (egazette.gov.in) has the notifications;
  - CBDT circulars are sometimes also on irsofficersonline.gov.in;
  - if nothing official is reachable, ask the user to download the CBDT circular and notification archives in a
    normal browser and drop them into `data/finance_raw/itax/manual/`.

  Do not bypass the bot protection.
- **MCA rules, notifications and circulars** (mca.gov.in is blocked). Rules and notifications appear in the e-Gazette.
  Otherwise use manual downloads, as above.
- **Income-tax Rules**: check whether India Code has them as subordinate legislation. If not, use the e-Gazette or a
  manual download.
- **Full AAR rulings**: GST Council lists only summaries. The state GST departments publish the ruling PDFs on their
  own sites (for example Maharashtra, Karnataka and Tamil Nadu). Add per-state modules for the largest states.
- **The 1961↔2025 Income-tax section mapping**: the department publishes navigator tables, but on the blocked site. Get
  them manually, or build the mapping from the 2025 Act's text.

### 4.4 Once downloaded: turn it into a RAG index
1. Extract text from the PDFs. Most are digital text; scanned ones need OCR. Normalise it and keep the provenance from
   the manifest.
2. Chunk the text by section for Acts and Rules (CBIC's section JSON helps here), by paragraph for circulars and
   orders.
3. Embed the chunks with the same BGE-small model as Legal, into new LanceDB tables next to the legal ones, for
   example `finance_statutes`, `finance_circulars` and `finance_rulings`.
4. Reuse what the legal corpus already has: the base Acts (Income-tax Act 1961, CGST, IGST, Companies Act, SEBI,
   RBI, BR, FEMA, IBC, Customs, PMLA) are in `data/acts_chunks.jsonl`. Remove duplicates of India Code downloads. Tax
   judgments from the Supreme Court and High Courts are in the HC/SC tables; filter them by the Acts they cite.
5. Add a Finance route in the router: what to search, and the intents (tax question, compliance, notice reply).
6. Add drafting templates: replies to GST and income-tax notices, an appeal, and a compliance checklist.
7. Build a fine-tuning set (about 10–20k Q&A pairs, with a held-out test set) with the cleaning pipeline used for
   Legal v2. Then train a 4B adapter on the HPC once `msai-ai-dl` resets around 2027-01-01, and evaluate it against
   the base model as in the Legal sweep.

### 4.5 Housekeeping
- Commit the parser fixes once the sample runs pass. Never commit `data/`.
- Write `scripts/finance_download/README.md`: how to start, stop, resume and check status, and what each source covers.
- Update the Finance scene on the landing page once it's live (`app/frontend/src/landing/data.ts`).

## 5. Rules for whoever continues this
- At most one request per second per host, one connection per host, and honour robots.txt.
- Use the generic User-Agent `SEVA-AI-corpus-builder/1.0 (research; polite crawler)`. Never put personal details in
  headers or URLs.
- Never solve CAPTCHAs or get around bot protection. Mark the source `blocked` and find an official alternative or a
  manual download.
- Download on the PC, not the HPC (its compute nodes have no internet).
- ITAT orders are out of scope.
