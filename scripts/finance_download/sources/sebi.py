"""SEBI (sebi.gov.in).

Legal section: Acts, Rules, Regulations, General Orders, Guidelines, Master Circulars, Circulars, Advisory/Guidance,
Gazette Notifications, Guidance Notes.  Enforcement: Orders (all types: Chairman/Members, Adjudicating Officers,
settlement orders, SAT appeals ... - the portal's single "orders" feed), Informal Guidance, Clarifications on
Insider Trading.

Listings are served by `HomeAction.do?doListing=yes&sid=S&ssid=N&smid=0`; the long ones (circulars, orders ...)
are paged through the AJAX endpoint `/sebiweb/ajax/home/getnewslistinfo.jsp` (POST, 25 rows/page) that the page's
own pager calls, sent with the same Referer/Origin/XHR headers the page itself uses.  Each row links either straight to
a PDF or to a detail page whose iframe embeds the PDF; the `sebi_page` handler resolves the latter.

(/js is disallowed by robots.txt, so the page scripts are never fetched.)
Not fetched by default: "Orders That Could Not be Served", "Unserved Summons/Notices", "Recovery Proceedings" and
"Auction Notices" (demand/recovery notices, ~25k mostly tiny notices).
"""
from __future__ import annotations

import re
from urllib.parse import parse_qs, unquote, urljoin, urlparse

from bs4 import BeautifulSoup

from core import BadContent, FetchError, parse_date, slug

NAME = "sebi"
DESC = "SEBI - legal framework (acts/rules/regulations/circulars/...) and enforcement orders"
BASE = "https://www.sebi.gov.in"
LIST = BASE + "/sebiweb/home/HomeAction.do?doListing=yes&sid={sid}&ssid={ssid}&smid=0"
AJAX = BASE + "/sebiweb/ajax/home/getnewslistinfo.jsp"

# (sid, ssid, category, priority, paged)
LISTINGS = [
    (1, 1, "acts", 5, False),
    (1, 2, "rules", 5, False),
    (1, 3, "regulations", 5, False),
    (1, 4, "general_orders", 6, False),
    (1, 5, "guidelines", 6, False),
    (1, 6, "master_circulars", 6, True),
    (1, 7, "circulars", 8, True),
    (1, 96, "advisory_guidance", 8, True),
    (1, 82, "gazette_notifications", 9, True),
    (1, 85, "guidance_notes", 9, True),
    (2, 10, "informal_guidance", 20, True),
    (2, 11, "insider_trading_clarifications", 20, True),
    (2, 9, "enforcement_orders", 30, True),
]
AJAX_HEADERS = {"X-Requested-With": "XMLHttpRequest", "Origin": BASE}


def _rows(soup):
    """Yield (date_text, title, [hrefs]) for every table row of a listing."""
    for tr in soup.select("table#sample_1 tbody tr"):
        tds = tr.find_all("td")
        if len(tds) < 2:
            continue
        links = [urljoin(BASE, a["href"]) for a in tr.find_all("a", href=True)]
        if not links:
            continue
        a = tr.find("a", href=True)
        title = (a.get("title") or a.get_text(" ", strip=True)).strip()
        yield tds[0].get_text(" ", strip=True), re.sub(r"\s+", " ", title), links


def _emit(ctx, category: str, priority: int, date_text: str, title: str, links: list[str], page_url: str):
    date = parse_date(date_text)
    year = date[:4] if date else (date_text if re.fullmatch(r"\d{4}", date_text or "") else None)
    cat = category
    if category == "enforcement_orders" and re.match(r"(?i)appeal no", title):
        cat, priority = "enforcement_sat_appeals", 45
    pdfs = [l for l in links if l.lower().split("?")[0].endswith(".pdf")]
    if pdfs:
        ctx.add(cat, pdfs[0], title=title, doc_date=date, year=year, page_url=page_url, priority=priority,
                meta={"expect": "pdf"})
        return
    page = links[0]
    if urlparse(page).netloc.endswith("sebi.gov.in") and page.lower().endswith(".html"):
        ctx.add(cat, page, title=title, doc_date=date, year=year, page_url=page_url, priority=priority,
                handler="sebi_page")


def _crawl(ctx, sid: int, ssid: int, category: str, priority: int, paged: bool):
    page_url = LIST.format(sid=sid, ssid=ssid)
    key = f"{sid}_{ssid}_page"
    resp = ctx.f.get(page_url)
    soup = BeautifulSoup(resp.text, "lxml")
    inner = soup.select_one("div.pagination_inner")
    total = 0
    if inner:
        m = re.search(r"of\s+(\d+)\s+records", inner.get_text(" ", strip=True))
        total = int(m.group(1)) if m else 0
    pages = (total + 24) // 25 if total else 1
    ctx.log.info("%s (sid=%s ssid=%s): %s records, %d page(s)", category, sid, ssid, total or "?", pages)
    start = int(ctx.m.cursor_get(ctx.source, key, "0"))
    if start == 0:
        for row in _rows(soup):
            _emit(ctx, category, priority, *row, page_url)
        ctx.m.cursor_set(ctx.source, key, "1")
        start = 1
    if not paged:
        return
    session_headers = dict(AJAX_HEADERS, Referer=page_url)
    for p in range(start, pages):
        ctx.check_stop()
        data = {"nextValue": "1", "next": "n", "search": "", "fromDate": "", "toDate": "", "fromYear": "",
                "toYear": "", "deptId": "-1", "sid": str(sid), "ssid": str(ssid), "smid": "0",
                "ssidhidden": str(ssid), "smidhidden": "0", "intmid": "-1", "sText": "", "ssText": "",
                "smText": "", "doDirect": str(p)}
        r = ctx.f.get(AJAX, method="POST", data=data, headers=session_headers)
        s = BeautifulSoup(r.text, "lxml")
        rows = list(_rows(s))
        if not rows:
            ctx.log.warning("%s page %d returned no rows - stopping this listing", category, p)
            break
        for row in rows:
            _emit(ctx, category, priority, *row, page_url)
        ctx.m.cursor_set(ctx.source, key, str(p + 1))


def discover(ctx):
    for sid, ssid, category, priority, paged in LISTINGS:
        ctx.check_stop()
        _crawl(ctx, sid, ssid, category, priority, paged)


# --------------------------------------------------------------------------- download handler
def handle_page(ctx, row):
    """Detail page -> embedded PDF (iframe ...?file=<pdf url>) -> store the PDF; pages without a PDF are kept as HTML."""
    resp = ctx.f.get(row["file_url"])
    soup = BeautifulSoup(resp.text, "lxml")
    pdf_url = None
    for fr in soup.find_all(["iframe", "embed"], src=True):
        m = re.search(r"[?&]file=([^&]+)", fr["src"])
        if m:
            pdf_url = unquote(m.group(1))
            break
    if not pdf_url:
        for a in soup.find_all("a", href=True):
            if a["href"].lower().split("?")[0].endswith(".pdf"):
                pdf_url = urljoin(BASE, a["href"])
                break
    if pdf_url:
        part = ctx.dest_path(row, ".part")
        info = ctx.f.download(urljoin(BASE, pdf_url), part, expect_pdf=True)
        ctx.finalize_download(row, part, info, expect_pdf=True)
        return
    main = soup.select_one("div.news_detail, section.department-slider, div#member-wrapper") or soup
    text = main.get_text(" ", strip=True)
    if len(text) < 400:
        raise BadContent("detail page has neither an embedded PDF nor substantial text")
    ctx.store_bytes(row, ("<!doctype html><meta charset='utf-8'>" + str(main)).encode("utf-8"), ".html", "text/html")


HANDLERS = {"sebi_page": handle_page}
