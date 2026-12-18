"""India Code (indiacode.gov.in, the official Legislative Department repository; DSpace REST API).

Used as the official source for statute text that the blocked sites (incometaxindia.gov.in, mca.gov.in) would
otherwise provide, plus the other core finance statutes.  For each title in ACTS the first title-browse hit whose name
starts with the requested title is taken; its original PDF (and the extracted text bitstream) are downloaded.
Titles that India Code does not (yet) hold are recorded in the source message so they can be fetched manually.

Note: /robots.txt on this host answers HTTP 500 (the Angular shell), i.e. no robots rules are published; only the
public read-only REST API (`/server/api/...`) is used.
"""
from __future__ import annotations

import re

from core import FetchError, parse_date, slug

NAME = "indiacode"
DESC = "India Code - Income-tax Act, GST Acts, Companies Act, LLP Act, SEBI/RBI/FEMA/PMLA/IBC ... statute PDFs"
API = "https://indiacode.gov.in/server/api/"

ACTS = [
    # direct tax
    "The Income-tax Act, 2025", "The Income-tax Act, 1961", "The Income Tax Act, 2025", "The Finance Act, 2026",
    "The Finance Act, 2025", "The Finance Act, 2024", "The Black Money (Undisclosed Foreign Income and Assets)",
    "The Prohibition of Benami Property Transactions Act", "The Taxation Laws (Amendment) Act, 2019",
    "The Vivad se Vishwas",
    # indirect tax
    "The Central Goods and Services Tax Act, 2017", "The Integrated Goods and Services Tax Act, 2017",
    "The Union Territory Goods and Services Tax Act, 2017", "The Goods and Services Tax (Compensation to States)",
    "The Customs Act, 1962", "The Customs Tariff Act, 1975",
    # corporate / MCA
    "The Companies Act, 2013", "The Limited Liability Partnership Act, 2008", "The Competition Act, 2002",
    "The Insolvency and Bankruptcy Code, 2016", "The Indian Partnership Act, 1932",
    "The Companies (Amendment) Act, 2020", "The Companies (Amendment) Act, 2019",
    # securities / banking / payments
    "The Securities and Exchange Board of India Act, 1992", "The Securities Contracts (Regulation) Act, 1956",
    "The Depositories Act, 1996", "The Reserve Bank of India Act, 1934", "The Banking Regulation Act, 1949",
    "The Foreign Exchange Management Act, 1999", "The Prevention of Money-laundering Act, 2002",
    "The Payment and Settlement Systems Act, 2007", "The Negotiable Instruments Act, 1881",
    "The Securitisation and Reconstruction of Financial Assets and Enforcement of Security Interest Act, 2002",
    "The Recovery of Debts and Bankruptcy Act, 1993", "The Insurance Act, 1938",
    "The Insurance Regulatory and Development Authority Act, 1999", "The Indian Stamp Act, 1899",
    "The Banking Laws (Amendment) Act, 2025", "The Credit Information Companies (Regulation) Act, 2005",
]


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def _first(m: dict, key: str) -> str:
    v = m.get(key) or []
    return v[0]["value"] if v else ""


def discover(ctx):
    missing = []
    seen_items = set()
    for title in ACTS:
        ctx.check_stop()
        try:
            data = ctx.f.json(API + "discover/browses/title/items", params={"startsWith": title, "size": 6})
        except FetchError as e:
            ctx.log.warning("browse %r failed: %s", title, e)
            missing.append(title + " (error)")
            continue
        items = data.get("_embedded", {}).get("items", [])
        want = _norm(title)
        hit = next((it for it in items if _norm(it["name"]).startswith(want)), None)
        if not hit:
            missing.append(title)
            continue
        if hit["uuid"] in seen_items:
            continue
        seen_items.add(hit["uuid"])
        md = hit.get("metadata", {})
        date = _first(md, "dc.date.issued")
        year = (re.search(r"(\d{4})", hit["name"]) or re.search(r"(\d{4})", date) or [None, None])[1]
        page = f"https://indiacode.gov.in/handle/{hit['handle']}"
        try:
            bundles = ctx.f.json(f"{API}core/items/{hit['uuid']}/bundles")["_embedded"]["bundles"]
        except (FetchError, KeyError) as e:
            ctx.log.warning("bundles for %s failed: %s", hit["name"], e)
            continue
        for b in bundles:
            if b["name"] not in ("ORIGINAL", "TEXT"):
                continue
            try:
                bits = ctx.f.json(b["_links"]["bitstreams"]["href"])["_embedded"]["bitstreams"]
            except (FetchError, KeyError):
                continue
            for bs in bits:
                url = bs["_links"]["content"]["href"]
                cat = "acts" if b["name"] == "ORIGINAL" else "acts_text"
                meta = {"name": bs["name"], "size": bs.get("sizeBytes")}
                if b["name"] == "ORIGINAL" and bs["name"].lower().endswith(".pdf"):
                    meta["expect"] = "pdf"
                ctx.add(cat, url, title=hit["name"], number=bs["name"], doc_date=date, year=year, page_url=page,
                        priority=5, meta=meta)
    if missing:
        msg = "not on India Code: " + "; ".join(missing)
        ctx.log.warning(msg)
        ctx.m.set_state(ctx.source, message=msg[:380])
