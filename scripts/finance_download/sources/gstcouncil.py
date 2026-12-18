"""GST Council advance rulings (gstcouncil.gov.in).

* /authority-for-advance-ruling?page=N  - Authority for Advance Ruling (AAR) listing, all states, ~320 pages x 10.
  The site publishes a *summary table* for each ruling (applicant, state, question/brief, order no. & date, section
  category) but no PDF link, so every row is stored as a small text document (category `aar`).
* /appellate-orders?page=N - Appellate AAR (AAAR) listing; every row carries an order PDF -> downloaded (category
  `aaar`) plus the same text summary.
* the two "details of AAR / AAAR" overview PDFs linked from /advance-rulings.
"""
from __future__ import annotations

import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from core import FetchError, parse_date, slug

NAME = "gstcouncil"
DESC = "GST Council - AAR and AAAR advance rulings (all states)"
BASE = "https://gstcouncil.gov.in"


def _clean(td) -> str:
    return re.sub(r"\s+", " ", td.get_text(" ", strip=True)).replace("\xad", "").strip()


def _crawl(ctx, path: str, category: str, has_pdf: bool):
    cursor_key = f"{category}_page"
    page = int(ctx.m.cursor_get(ctx.source, cursor_key, "0"))
    last = None
    while True:
        ctx.check_stop()
        url = f"{BASE}{path}?page={page}"
        resp = ctx.f.get(url)
        soup = BeautifulSoup(resp.text, "lxml")
        if last is None:
            pager = [int(m.group(1)) for a in soup.select("a[href*='page=']")
                     for m in [re.search(r"page=(\d+)", a["href"])] if m]
            last = max(pager) if pager else page
            ctx.log.info("%s: %d pages", category, last + 1)
        table = soup.select_one("table")
        rows = table.select("tbody tr") if table else []
        if not rows:
            break
        heads = [_clean(th) for th in table.find_all("th")]
        for tr in rows:
            tds = tr.find_all("td")
            cells = [_clean(td) for td in tds]
            if len(cells) < 5:
                continue
            rec = dict(zip(heads, cells))
            sr = cells[0]
            applicant = cells[1]
            state = cells[2]
            if category == "aar":
                brief, order = cells[3], cells[4]
                section = cells[5] if len(cells) > 5 else ""
                against = ""
            else:
                order, brief = cells[3], cells[4]
                against = cells[6] if len(cells) > 6 else ""
                section = ""
            key = f"{BASE}{path}#{slug(state)}-{slug(order, 60)}-{slug(applicant, 40)}"
            text = (f"Category: {'Authority for Advance Ruling (AAR)' if category == 'aar' else 'Appellate Authority for Advance Ruling (AAAR)'}\n"
                    f"Applicant: {applicant}\nState/UT: {state}\nOrder No. & Date: {order}\n"
                    + (f"Section category: {section}\n" if section else "")
                    + (f"Against AR order: {against}\n" if against else "")
                    + f"\nQuestion / brief of ruling:\n{brief}\n\nSource listing: {url}\n")
            date = parse_date(order)
            ctx.inline(category, key, text, ext=".txt", ctype="text/plain", title=f"{applicant} - {state}",
                       number=order, doc_date=date, page_url=url, priority=40)
            if has_pdf:
                a = tr.find("a", href=re.compile(r"\.pdf", re.I))
                if a:
                    ctx.add(category + "_pdf", urljoin(BASE, a["href"]), title=f"{applicant} - {state}",
                            number=order, doc_date=date, page_url=url, priority=15, meta={"expect": "pdf"})
        ctx.m.cursor_set(ctx.source, cursor_key, str(page + 1))
        page += 1
        if page > last:
            break


def discover(ctx):
    # overview PDFs
    resp = ctx.f.get(f"{BASE}/advance-rulings")
    soup = BeautifulSoup(resp.text, "lxml")
    for a in soup.find_all("a", href=re.compile(r"(aar|aaar).*\.pdf", re.I)):
        ctx.add("overview", urljoin(BASE, a["href"]), title=a.get_text(" ", strip=True),
                page_url=f"{BASE}/advance-rulings", priority=5, meta={"expect": "pdf"})
    _crawl(ctx, "/appellate-orders", "aaar", has_pdf=True)
    _crawl(ctx, "/authority-for-advance-ruling", "aar", has_pdf=False)
