"""Reserve Bank of India (rbi.org.in).

* Master Directions list (BS_ViewMasterDirections.aspx) and Master Circulars lists (one page per department,
  BS_ViewMasterCirculardetails.aspx?did=N)  -> PDFs on rbidocs.rbi.org.in
* Standalone circulars list.
* Every notification page `Scripts/NotificationUser.aspx?Id=N`, N = 1.. (sequential, ~13.8k pages since 2004):
  the PDF is downloaded and the notification text (the content block of the page, not the site chrome) is stored
  as HTML, so notifications without a PDF are still captured.
The notification sweep keeps a cursor (last Id scanned) and ends after 200 consecutive empty Ids past the last
known one.
"""
from __future__ import annotations

import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from core import FetchError, parse_date, slug

NAME = "rbi"
DESC = "RBI - master directions, master circulars, all notifications/circulars since 2004"
BASE = "https://www.rbi.org.in/Scripts/"
NOTIF = BASE + "NotificationUser.aspx?Id={}"
KNOWN_MAX = 13780  # highest Id seen when written; the sweep continues until 200 empty Ids in a row
EMPTY_STOP = 200


def _https(u: str) -> str:
    return re.sub(r"^http://", "https://", u)


def _pdf_links(soup, scope=None):
    scope = scope or soup
    return [_https(urljoin(BASE, a["href"])) for a in scope.find_all("a", href=True)
            if re.search(r"rbidocs\.rbi\.org\.in/rdocs/.*\.pdf$", a["href"], re.I)]


def _list_page(ctx, url: str, category: str, priority: int):
    soup = BeautifulSoup(ctx.f.get(url).text, "lxml")
    table = soup.select_one("table.tablebg")
    if not table:
        return soup
    group, date = "", None
    for tr in table.find_all("tr"):
        hdr = tr.find("td", class_="tableheader")
        if hdr and hdr.get("colspan"):
            txt = hdr.get_text(" ", strip=True)
            d = parse_date(txt)
            if d:
                date = d
            else:
                group = txt
            continue
        link = tr.find("a", class_="link2")
        pdfs = _pdf_links(None, tr)
        if not pdfs:
            continue
        title = link.get_text(" ", strip=True) if link else slug(pdfs[0])
        page = urljoin(BASE, link["href"]) if link else url
        for p in pdfs[:1]:
            ctx.add(category, p, title=title, doc_date=date, page_url=page, priority=priority,
                    meta={"expect": "pdf", "group": group})
    return soup


def _discover_lists(ctx):
    _list_page(ctx, BASE + "BS_ViewMasterDirections.aspx", "master_directions", 5)
    soup = _list_page(ctx, BASE + "BS_ViewMasterCirculardetails.aspx", "master_circulars", 6)
    dids = sorted({re.search(r"did=(\d+)", a["href"]).group(1) for a in soup.find_all("a", href=True)
                   if re.search(r"BS_ViewMasterCirculardetails\.aspx\?did=\d+", a["href"], re.I)})
    for did in dids:
        ctx.check_stop()
        _list_page(ctx, f"{BASE}BS_ViewMasterCirculardetails.aspx?did={did}", "master_circulars", 6)
    # standalone circulars: rows link to notification pages (covered by the Id sweep) - nothing extra to fetch.


def _extract(soup):
    """Return (title, number, date, pdf_urls, content_html) from a NotificationUser page, or None if empty."""
    table = soup.select_one("div.NotificationUser table.tablebg") or soup.select_one("table.tablebg")
    if not table:
        return None
    head = table.select_one("td.tableheader b")
    title = head.get_text(" ", strip=True) if head else ""
    body = table.select_one("table.td")
    if not title and not body:
        return None
    text = body.get_text(" ", strip=True) if body else ""
    pdfs = _pdf_links(soup, table)
    number = ""
    m = re.search(r"(RBI/\d{4}-\d{2,4}/\d+)", text[:600])
    if m:
        number = m.group(1)
    else:
        m = re.search(r"\b([A-Z]{2,}(?:\.[A-Za-z]+)*\.?[ ]?No\.?[^\s]{2,40})", text[:600])
        number = m.group(1) if m else ""
    date = None
    m = re.search(r"((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}, \d{4})", text[:1500])
    if m:
        date = parse_date(m.group(1))
    if not date:
        m = re.search(r"(\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{4})", text[:1500])
        date = parse_date(m.group(1)) if m else None
    return title, number, date, pdfs, str(table)


def _sweep(ctx):
    nid = int(ctx.m.cursor_get(ctx.source, "notif_id", "0")) + 1
    empty = 0
    while True:
        ctx.check_stop()
        url = NOTIF.format(nid)
        try:
            soup = BeautifulSoup(ctx.f.get(url).text, "lxml")
            info = _extract(soup)
        except FetchError as e:
            ctx.log.warning("Id %d: %s", nid, e)
            info = None
            if getattr(e, "status", None) not in (404, 410):
                raise
        if info is None:
            empty += 1
            if nid > KNOWN_MAX and empty >= EMPTY_STOP:
                ctx.log.info("sweep ended at Id %d (%d empty in a row)", nid, empty)
                return
        else:
            empty = 0
            title, number, date, pdfs, html = info
            year = date[:4] if date else None
            if not year:
                m = re.search(r"/(\d{4})-\d{2}/", number or "")
                year = m.group(1) if m else None
            for p in pdfs[:1]:
                ctx.add("notifications", p, title=title, number=number, doc_date=date, year=year,
                        page_url=url, priority=10, meta={"expect": "pdf", "notif_id": nid})
            page_html = ("<!doctype html><meta charset='utf-8'>"
                         f"<!-- source: {url} -->\n{html}")
            ctx.inline("notifications_text", url, page_html, title=title, number=number, doc_date=date,
                       year=year, page_url=url, priority=10, meta={"notif_id": nid})
        ctx.m.cursor_set(ctx.source, "notif_id", str(nid))
        nid += 1


def discover(ctx):
    if ctx.m.cursor_get(ctx.source, "lists_done") != "1":
        _discover_lists(ctx)
        ctx.m.cursor_set(ctx.source, "lists_done", "1")
    _sweep(ctx)
