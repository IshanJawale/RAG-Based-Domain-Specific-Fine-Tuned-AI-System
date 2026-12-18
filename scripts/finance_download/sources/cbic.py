"""CBIC GST legal corpus via the Tax Information Portal (taxinformation.cbic.gov.in).

cbic-gst.gov.in no longer hosts the GST legislation (it is the ACES/CE&ST archive); CBIC moved the legal text to the
Tax Information Portal, an Angular app over a public JSON API that is linked from www.cbic.gov.in. We use the same
read-only endpoints the web pages use (robots.txt only disallows /api/account, /api/users, /management ...).

Covers GST: Acts, Rules, Forms, Notifications (Central Tax, Central Tax (Rate), Integrated Tax (+Rate), UT Tax (+Rate),
Compensation Cess (+Rate)), Circulars, Instructions/Guidelines, Orders. English versions only.
"""
from __future__ import annotations

import json

from core import FetchError, parse_date, slug

NAME = "cbic"
DESC = "CBIC GST - acts, rules, forms, notifications, circulars, instructions, orders (taxinformation.cbic.gov.in)"
BASE = "https://taxinformation.cbic.gov.in/"
API = BASE + "api/"
GST = 1000001  # tax id of GST in the portal
PAGE = BASE + "content-page/tax/gst/"

NOTIF_CATEGORIES = ["Central Tax", "Central Tax (Rate)", "Integrated Tax", "Integrated Tax (Rate)",
                    "Union Territory Tax", "Union Territory Tax (Rate)", "Compensation Cess", "Compensation Cess (Rate)"]


def _is_gst(row: dict) -> bool:
    for key in ("tax", "taxId", "cbicTaxMst"):
        v = row.get(key)
        if isinstance(v, dict) and v.get("id") == GST:
            return True
    return False


def discover(ctx):
    add = ctx.add

    # ---- acts (PDF served through content/pdf/<repository path> as base64 JSON)
    for a in ctx.f.json(API + "cbic-act-msts"):
        ctx.check_stop()
        if not _is_gst(a) or not a.get("contentFilePath") or a.get("isActive") == "N":
            continue
        path = a["contentFilePath"].replace("\\", "/")
        add("acts", BASE + "content/pdf/" + path, title=a["actName"], number=f"Act {a.get('actNo', '')}".strip(),
            doc_date=a.get("amendDt") or a.get("issueDt"), page_url=PAGE + "acts", handler="b64_json",
            priority=10, meta={"expect": "pdf", "act_id": a["id"]})

    # ---- rules
    for r in ctx.f.json(API + "cbic-rule-msts"):
        ctx.check_stop()
        if not _is_gst(r) or r.get("isActive") == "N":
            continue
        add("rules", f"{API}cbic-rule-msts/download/{r['id']}", title=r.get("ruleDocName") or "",
            number=r.get("ruleDocNo") or "", doc_date=r.get("amendDt") or r.get("issueDt"),
            page_url=PAGE + "rules", handler="b64_json", priority=10,
            meta={"expect": "pdf", "category": r.get("ruleCategory")})

    # ---- forms
    for f in ctx.f.json(API + "cbic-form-msts"):
        ctx.check_stop()
        if not _is_gst(f) or f.get("isActive") == "N" or not f.get("contentFilePath"):
            continue
        add("forms", f"{API}cbic-form-msts/download/{f['id']}/ENG", title=f.get("formName") or "",
            number=f.get("formNo") or "", doc_date=f.get("amendDt") or f.get("issueDt"), page_url=PAGE + "forms",
            handler="b64_json", priority=30, meta={"expect": "pdf", "category": f.get("formCategory")})

    # ---- notifications, per category
    for cat in NOTIF_CATEGORIES:
        ctx.check_stop()
        for n in ctx.f.json(f"{API}cbic-notification-msts/fetchNotificationByCategory/{GST}/{cat}"):
            if not n.get("docFilePath"):
                continue
            add("notifications_" + slug(cat.lower().replace("(", "").replace(")", ""), 40),
                f"{API}cbic-notification-msts/download/{n['id']}/ENG", title=n.get("notificationName") or "",
                number=n.get("notificationNo") or "", doc_date=n.get("notificationDt"),
                page_url=PAGE + "notifications", handler="b64_json", priority=20,
                meta={"expect": "pdf", "category": cat})

    # ---- circulars
    for c in ctx.f.json(f"{API}cbic-circular-msts/fetchAllCircularsByTaxId/{GST}"):
        ctx.check_stop()
        if not c.get("docFilePath"):
            continue
        add("circulars", f"{API}cbic-circular-msts/download/{c['id']}/ENG", title=c.get("circularName") or "",
            number=c.get("circularNo") or "", doc_date=c.get("circularDt"), page_url=PAGE + "circulars",
            handler="b64_json", priority=20, meta={"expect": "pdf", "category": c.get("circularCategory")})

    # ---- instructions / guidelines
    for i in ctx.f.json(API + "cbic-instruction-msts"):
        ctx.check_stop()
        if not _is_gst(i) or not i.get("docFilePath") or i.get("isActive") == "N":
            continue
        add("instructions", f"{API}cbic-instruction-msts/download/{i['id']}/ENG",
            title=i.get("instructionName") or "", number=i.get("instructionNo") or "",
            doc_date=i.get("instructionDt"), page_url=PAGE + "instructions", handler="b64_json", priority=25,
            meta={"expect": "pdf"})

    # ---- orders
    for o in ctx.f.json(API + "cbic-order-msts"):
        ctx.check_stop()
        if not _is_gst(o) or not o.get("docFilePath") or o.get("isActive") == "N":
            continue
        add("orders", f"{API}cbic-order-msts/download/{o['id']}/ENG", title=o.get("orderName") or "",
            number=o.get("orderNo") or "", doc_date=o.get("orderDt"), page_url=PAGE + "orders",
            handler="b64_json", priority=25, meta={"expect": "pdf", "category": o.get("orderCategory")})

    # ---- structured section-wise text of each Act (JSON), handy for section-level RAG chunking
    for a in ctx.f.json(API + "cbic-act-msts"):
        ctx.check_stop()
        if not _is_gst(a) or a.get("isActive") == "N":
            continue
        url = f"{API}cbic-act-section-msts?actId={a['id']}"
        if ctx.m.exists(ctx.source, url):
            continue
        try:
            sections = ctx.f.json(url)
        except FetchError as e:
            ctx.log.warning("sections for act %s unavailable: %s", a["id"], e)
            continue
        ctx.inline("acts_sections_json", url, json.dumps(sections, ensure_ascii=False), ext=".json",
                   ctype="application/json", title=a["actName"] + " (section-wise text)",
                   number=f"Act {a.get('actNo', '')}", doc_date=a.get("amendDt"), page_url=PAGE + "acts",
                   priority=10)
