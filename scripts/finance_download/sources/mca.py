"""Ministry of Corporate Affairs (mca.gov.in): Companies Act rules, notifications, circulars, LLP rules.

Status as probed on 2026-12-18: www.mca.gov.in answers every request with the Akamai "Access Denied" page (HTTP 403)
and the bare host presents a certificate chain that does not validate. Not evaded -> `blocked`.
The Companies Act 2013 and LLP Act 2008 texts are collected from India Code (sources/indiacode.py).
"""
from __future__ import annotations

NAME = "mca"
DESC = "mca.gov.in - Companies Act rules, notifications, circulars, LLP rules"
ENTRY = "https://www.mca.gov.in/content/mca/global/en/acts-rules/companies-act/rules.html"


def discover(ctx):
    ctx.f.get(ENTRY, check_robots=False, tries=1)
    raise NotImplementedError("mca.gov.in became reachable - implement the listing crawler")
