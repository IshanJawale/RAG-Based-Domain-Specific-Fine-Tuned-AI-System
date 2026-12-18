"""Income-tax Department (incometaxindia.gov.in): Income-tax Act/Rules, CBDT circulars and notifications.

Status as probed on 2026-12-18: the site sits behind Akamai bot protection that answers every request from a
non-browser client (including robots.txt and the home page) with "Access Denied" (HTTP 403). We do not try to
evade that, so the source is reported as `blocked`. The probe is repeated on each run in case access is opened.

Income-tax *Act* text is still collected from India Code (see sources/indiacode.py).
"""
from __future__ import annotations

NAME = "itax"
DESC = "incometaxindia.gov.in - Income-tax Act/Rules, CBDT circulars + notifications"
ENTRY = "https://www.incometaxindia.gov.in/pages/communications/circulars.aspx"


def discover(ctx):
    # Raises BlockedError (-> source marked `blocked`) when the Akamai block page is returned.
    ctx.f.get(ENTRY, check_robots=False, tries=1)
    # If we ever get here, access is open: a real crawler for circulars.aspx / notifications.aspx is still needed.
    raise NotImplementedError("incometaxindia.gov.in became reachable - implement the listing crawler")
