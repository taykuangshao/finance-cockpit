#!/usr/bin/env python3
"""Automated mobile-first layout regression gate for taykuangshao/finance-cockpit.

Renders `index.html` in headless Chromium with a zero-PII synthetic stress payload
across all 7 tabs (and key sub-tabs) on mobile, landscape, tablet, and desktop
viewports, plus a 120% root font-scale pass at 375px.

Asserts:
  1. Zero document horizontal overflow (`scrollWidth <= innerWidth`)
  2. Zero primary nav (`#mainTabs`) horizontal scroll, clipping, or 2-row wrapping
  3. Every primary nav & header action button meets >=44px tap height
  4. Zero uncontained overflowing elements (outside intentional `overflow-x-auto` scrollers)
  5. Zero runtime JavaScript errors (`pageerror`)
"""

from __future__ import annotations

import argparse
import http.server
import os
import shutil
import sys
import threading
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]

VIEWPORTS = [
    (360, 800, "mobile-360"),
    (375, 812, "mobile-375"),
    (390, 844, "mobile-390"),
    (640, 800, "landscape-640"),
    (768, 1024, "tablet-768"),
    (1280, 800, "desktop-1280"),
]

VIEWS = [
    ("nw", "setTab_('nw');"),
    ("inv_portfolio", "activeInvView='portfolio';setTab_('inv');"),
    ("inv_strategy", "activeInvView='strategy';setTab_('inv');"),
    ("exp", "setTab_('exp');"),
    ("cards_tap", "activeCardView='tap';setTab_('cards');"),
    ("cards_lab", "activeCardView='lab';setTab_('cards');"),
    ("travel_trips", "activeTravelView='trips';setTab_('travel');"),
    ("travel_miles", "activeTravelView='miles';setTab_('travel');"),
    ("ins_active", "insPortableOnly=false;setTab_('ins');"),
    ("ins_portable", "insPortableOnly=true;setTab_('ins');"),
    ("docs", "setTab_('docs');"),
]


def build_synthetic_payload() -> dict:
    """Zero-PII stress payload exercising all tabs, sub-tabs, badges, and filters."""
    months = [f"2026-{m:02d}" for m in range(1, 13)]
    wb = {
        "title": "Personal Finance",
        "meta": {"scope": "personal", "syncedAt": "2026-12-15T03:00:00Z"},
        "monthly": [
            {
                "month": m,
                "net": 3450,
                "fixed": 1100,
                "subscription": 120,
                "variable": 1630,
                "oneOff": 600,
                "varBudget": 2000,
                "varDiff": 370,
                "rewards": 95,
                "ccSpend": 2870,
                "nonCcSpend": 580,
                "cards": {"Card A": 1050, "Card B": 820, "Card C": 600, "Card D": 400},
            }
            for m in months
        ],
        "transactions": [
            {
                "date": "2026-11-15",
                "month": "2026-11",
                "desc": "SAMPLE SUPERMARKET VERY LONG MERCHANT DESCRIPTION PTE LTD",
                "amount": 85.40,
                "category": "Groceries",
                "costType": "Variable",
                "source": "Card A",
                "channel": "Credit Card",
                "pool": "Primary",
                "subHabit": "",
                "reward": 3.42,
                "note": "",
            },
            {
                "date": "2026-11-12",
                "month": "2026-11",
                "desc": "UTILITIES PROVIDER",
                "amount": 142.00,
                "category": "Utilities & Telco",
                "costType": "Fixed",
                "source": "Bank GIRO",
                "channel": "Bank / Cash",
                "pool": "Primary",
                "subHabit": "Own Home — Utilities",
                "reward": 0,
                "note": "",
            },
            {
                "date": "2026-11-10",
                "month": "2026-11",
                "desc": "STREAMING SERVICE",
                "amount": 13.98,
                "category": "Subscriptions",
                "costType": "Subscription",
                "source": "Card B",
                "channel": "Credit Card",
                "pool": "Joint",
                "subHabit": "Streaming Plus",
                "reward": 0.56,
                "note": "",
            },
            {
                "date": "2026-11-05",
                "month": "2026-11",
                "desc": "AIRLINE BOOKING",
                "amount": 600.00,
                "category": "Travel & Holidays",
                "costType": "One-Off",
                "source": "Card C",
                "channel": "Credit Card",
                "pool": "Primary",
                "subHabit": "Sample Trip • Flights",
                "reward": 18.0,
                "note": "",
            },
        ],
        "nwHistory": [
            {"month": "2026-10", "totalNw": 320000, "finNw": 320000, "liqNw": 165000, "liqCash": 45000, "liqYield": 0, "liqEq": 120000, "statLocked": 85000},
            {"month": "2026-11", "totalNw": 332000, "finNw": 332000, "liqNw": 174000, "liqCash": 48000, "liqYield": 0, "liqEq": 126000, "statLocked": 87000},
        ],
        "accounts": [
            {"name": "High Yield Savings", "institution": "Bank A", "bucket": "Cash & Yield", "liquidity": "Liquid", "valueSgd": 48000, "owner": "Self", "verified": "2026-11-30", "notes": "Bonus interest tier with GIRO + card spend"},
            {"name": "Brokerage Portfolio", "institution": "Broker A", "bucket": "Liquid Equities", "liquidity": "Liquid", "valueSgd": 126000, "owner": "Self", "verified": "2026-11-30", "notes": "Global ETF + single stock picks"},
            {"name": "Statutory Retirement", "institution": "CPF", "bucket": "CPF", "liquidity": "Locked", "valueSgd": 87000, "owner": "Self", "verified": "2026-11-30", "notes": "Statutory interest"},
        ],
        "liveTripLedger": [
            {
                "msgId": "manual_sample_001",
                "tripId": "sample_trip_2026",
                "tripName": "Sample Autumn Trip",
                "date": "2026-11-05",
                "timestamp": "2026-11-05 14:20",
                "source": "Card A",
                "merchant": "Sample Cafe Overseas",
                "currency": "JPY",
                "nativeAmount": 3500,
                "fxRate": 0.0088,
                "amountSgd": 30.80,
                "status": "provisional",
                "note": "Manual quick-add",
            }
        ],
        "cardRules": [
            {"shortName": "Card A", "fullName": "Sample Miles Card A", "bank": "Bank A", "last4": "XXXX", "rewardType": "4 mpd", "bonusRate": "4 mpd", "minSpend": 0, "cap": 1110, "annualFee": 196.2, "deadline": "2027-01", "verdict": "KEEP", "rule": "Contactless mobile pay up to S$1,110/m"},
            {"shortName": "Card B", "fullName": "Sample Online Card B", "bank": "Bank B", "last4": "YYYY", "rewardType": "4 mpd", "bonusRate": "4 mpd", "minSpend": 0, "cap": 1000, "annualFee": 196.2, "deadline": "2027-02", "verdict": "KEEP", "rule": "Online spend up to S$1,000/m"},
            {"shortName": "__INVPROF__", "fullName": "CORE", "bank": "2026-11-30", "last4": "2026-12-01", "rewardType": "EMP", "minSpend": 15, "cap": 5, "annualFee": 60000, "deadline": "25|70", "verdict": "Hold vested"},
            {"shortName": "__INVTHESIS__", "fullName": "TICKA", "bank": "Company A Holdings", "last4": "pick", "rewardType": "US|USD", "bonusRate": "Exit", "deadline": "2026-12-31", "verdict": "1y", "rule": "Thesis summary||KPI 1;KPI 2||Sell trigger||2026-12-01"},
            {"shortName": "__INVHOLD__", "fullName": "CORE", "bank": "Global Equity UCITS ETF", "last4": "IBKR", "rewardType": "core|IE|USD", "bonusRate": "1000|7.5|8.5|1.34", "minSpend": 85000, "cap": 75000, "annualFee": 10000, "deadline": "67.5|13.3", "verdict": "500|0|10500"},
            {"shortName": "__INVHOLD__", "fullName": "TICKA", "bank": "Company A Holdings", "last4": "IBKR", "rewardType": "pick|US|USD", "bonusRate": "100|300|280|1.34", "minSpend": 37520, "cap": 40200, "annualFee": -2680, "deadline": "29.8|-6.7", "verdict": "0|0|-2680"},
            {"shortName": "__INVINDEX__", "fullName": "CORE", "bank": "Global Equity ETF", "last4": "IBKR", "rewardType": "IE|USD", "bonusRate": "Current", "minSpend": 0.15, "cap": 0, "annualFee": 0.25, "deadline": "0.40", "rule": "Low TER global ETF"},
            {"shortName": "__INS__", "fullName": "Shield Plan + Rider", "bank": "Insurer A", "last4": "Self", "rewardType": "Hospitalisation|Active|Personal|Annual|680", "bonusRate": "As-charged Private", "rule": "Covers hospitalisation"},
            {"shortName": "__INS__", "fullName": "Term Life + TPD + CI", "bank": "Insurer B", "last4": "Partner", "rewardType": "Death/TPD|Active|Personal|Annual|950", "bonusRate": "500000", "rule": "Covers death and TPD"},
            {"shortName": "__INSTGT__", "fullName": "Death / TPD", "bank": "Self", "last4": "500000", "rewardType": "500000", "bonusRate": "Covered", "rule": "Target 5x annual income"},
            {"shortName": "__INSDOC__", "fullName": "Policy Schedule", "bank": "Self", "last4": "Pending", "rewardType": "Finance/Insurance/|Pending|Annual|2026-01", "bonusRate": "1", "rule": "Upload latest schedule"},
            {"shortName": "__WGOAL__", "fullName": "Major Milestone", "bank": "2027-06", "last4": "High", "rewardType": "40000|25000|Liquid", "bonusRate": "On Track", "rule": "Milestone target"},
            {"shortName": "__TAP__", "fullName": "Dining & Cafes", "bank": "Card A", "last4": "4 mpd", "rewardType": "solo|Contactless", "bonusRate": "Card B", "rule": "Tap via mobile wallet"},
            {"shortName": "__MILEMETA__", "fullName": "Sample Long Haul Trip", "bank": "2027-04", "last4": "Business", "rewardType": "2 pax|Miles Program", "bonusRate": "Sweet Spot", "minSpend": 160000, "cap": 4800, "annualFee": 3.0, "deadline": "2026-06", "verdict": "Book 11 months ahead", "rule": "Transfer from Bank A"},
            {"shortName": "__TRIPCFG__", "fullName": "sample_trip_2026", "bank": "Sample Autumn Trip", "last4": "2026-11-01", "rewardType": "2026-11-15", "bonusRate": "JPY", "minSpend": 3500, "cap": 0, "annualFee": 0, "deadline": "", "verdict": "", "rule": "Sample Trip"},
        ],
        "ssb": [],
    }
    return {"workbooks": {"personal": wb, "household": wb}, "syncedAt": "2026-12-15T03:00:00Z"}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        pass


def find_chrome() -> str | None:
    for candidate in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    for name in ("google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    return None


def audit_view(page, vw: int, label: str, view_name: str, font_scale_pct: int = 100) -> list[str]:
    info = page.evaluate(
        """() => {
            const vw = window.innerWidth;
            const docSw = document.documentElement.scrollWidth;
            const nav = document.getElementById('mainTabs');
            const navRect = nav ? nav.getBoundingClientRect() : null;
            const navBtns = nav ? Array.from(nav.querySelectorAll('button')).map(b => {
                const r = b.getBoundingClientRect();
                return {
                    tab: b.dataset.tab || '',
                    left: r.left,
                    right: r.right,
                    width: r.width,
                    height: r.height,
                    sw: b.scrollWidth,
                    cw: b.clientWidth
                };
            }) : [];
            const headerBtns = Array.from(document.querySelectorAll('header button')).filter(b => {
                const r = b.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && !b.closest('#mainTabs');
            }).map(b => {
                const r = b.getBoundingClientRect();
                return { id: b.id || b.getAttribute('aria-label') || 'btn', height: r.height, right: r.right };
            });
            const offenders = [];
            document.querySelectorAll('header *, main *, nav *').forEach(el => {
                const r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0) return;
                if (r.right > vw + 2) {
                    let cur = el.parentElement;
                    let inScroller = false;
                    while (cur) {
                        const ox = getComputedStyle(cur).overflowX;
                        if (ox === 'auto' || ox === 'scroll') {
                            inScroller = true;
                            break;
                        }
                        cur = cur.parentElement;
                    }
                    if (!inScroller) {
                        offenders.push({
                            tag: el.tagName,
                            id: el.id || '',
                            cls: (el.className || '').toString().slice(0, 60),
                            right: Math.round(r.right),
                            txt: (el.innerText || '').trim().slice(0, 28)
                        });
                    }
                }
            });
            return {
                vw,
                docOverflow: docSw - vw,
                nav: navRect ? {
                    width: navRect.width,
                    height: navRect.height,
                    scrollWidth: nav.scrollWidth,
                    clientWidth: nav.clientWidth,
                    btnCount: navBtns.length
                } : null,
                navBtns,
                headerBtns,
                offenders: offenders.slice(0, 4),
                offenderCount: offenders.length
            };
        }"""
    )

    failures: list[str] = []
    ctx = f"{label} ({vw}px, font={font_scale_pct}%) [{view_name}]"

    if info["docOverflow"] > 1:
        failures.append(f"{ctx}: document horizontal overflow +{info['docOverflow']}px")

    nav = info["nav"]
    if not nav or nav["btnCount"] == 0:
        failures.append(f"{ctx}: #mainTabs missing or empty")
    else:
        if nav["btnCount"] > 6:
            failures.append(f"{ctx}: #mainTabs has {nav['btnCount']} tabs (max 6 allowed on mobile bottom bar)")
        if nav["scrollWidth"] > nav["clientWidth"] + 1:
            failures.append(f"{ctx}: #mainTabs scrolls horizontally (scrollWidth={nav['scrollWidth']} > clientWidth={nav['clientWidth']})")
        max_nav_h = 84 if font_scale_pct > 100 else 72
        if nav["height"] > max_nav_h:
            failures.append(f"{ctx}: #mainTabs wrapped vertically (height={nav['height']:.0f}px > {max_nav_h}px)")
        for b in info["navBtns"]:
            if b["left"] < -1 or b["right"] > vw + 1:
                failures.append(f"{ctx}: nav tab '{b['tab']}' clipped outside viewport (left={b['left']:.0f}, right={b['right']:.0f}, vw={vw})")
            if b["height"] < 43.5:
                failures.append(f"{ctx}: nav tab '{b['tab']}' tap height {b['height']:.1f}px < 44px")

    for hb in info["headerBtns"]:
        if hb["right"] > vw + 2:
            failures.append(f"{ctx}: header button '{hb['id']}' overflows viewport (right={hb['right']:.0f} > {vw})")
        if hb["height"] < 43.5 and font_scale_pct == 100:
            failures.append(f"{ctx}: header button '{hb['id']}' tap height {hb['height']:.1f}px < 44px")

    if info["offenderCount"] > 0 and font_scale_pct == 100:
        sample = info["offenders"][0]
        failures.append(
            f"{ctx}: {info['offenderCount']} uncontained overflowing element(s), e.g. "
            f"<{sample['tag']} class='{sample['cls']}'> right={sample['right']}px > {vw}px ('{sample['txt']}')"
        )

    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description="Mobile-first layout regression gate for finance-cockpit.")
    parser.add_argument("--screenshots", type=Path, default=None, help="Optional directory to save 375px verification screenshots.")
    args = parser.parse_args()

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("❌ Playwright is not installed (`pip install playwright`). Cannot run mobile layout gate.", file=sys.stderr)
        return 1

    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)

    handler = lambda *a, **kw: QuietHandler(*a, directory=str(REPO_ROOT), **kw)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    payload = build_synthetic_payload()
    failures: list[str] = []
    js_errors: list[str] = []

    chrome_path = find_chrome()
    launch_kwargs = {"headless": True}
    if chrome_path:
        launch_kwargs["executable_path"] = chrome_path

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(**launch_kwargs)
            try:
                for vw, vh, label in VIEWPORTS:
                    page = browser.new_page(viewport={"width": vw, "height": vh})
                    page.on("pageerror", lambda err, lbl=label: js_errors.append(f"{lbl}: {err}"))
                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    page.evaluate(
                        """(pl) => {
                            PAYLOAD = pl;
                            document.getElementById('onboardingBox').classList.add('hidden');
                            renderApp();
                        }""",
                        payload,
                    )
                    page.wait_for_timeout(150)

                    for view_name, js_cmd in VIEWS:
                        page.evaluate(f"() => {{ {js_cmd} }}")
                        page.wait_for_timeout(100)
                        failures.extend(audit_view(page, vw, label, view_name, 100))
                        if args.screenshots and vw == 375 and view_name in ("nw", "inv_portfolio", "ins_active"):
                            page.screenshot(path=str(args.screenshots / f"mobile_375_{view_name}.png"))

                    page.close()

                # Dynamic Type / 120% root font-scale resilience check on 375px phone
                page = browser.new_page(viewport={"width": 375, "height": 812})
                page.on("pageerror", lambda err: js_errors.append(f"font-120: {err}"))
                page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                page.evaluate(
                    """(pl) => {
                        document.documentElement.style.fontSize = '120%';
                        PAYLOAD = pl;
                        document.getElementById('onboardingBox').classList.add('hidden');
                        renderApp();
                    }""",
                    payload,
                )
                page.wait_for_timeout(150)
                for view_name, js_cmd in (("nw", "setTab_('nw');"), ("inv_portfolio", "activeInvView='portfolio';setTab_('inv');"), ("ins_active", "insPortableOnly=false;setTab_('ins');")):
                    page.evaluate(f"() => {{ {js_cmd} }}")
                    page.wait_for_timeout(100)
                    failures.extend(audit_view(page, 375, "mobile-375-font120", view_name, 120))
                page.close()
            finally:
                browser.close()
    finally:
        server.shutdown()

    if js_errors:
        failures.extend(f"JS runtime error: {e}" for e in js_errors)

    if failures:
        print("❌ MOBILE LAYOUT GATE FAILED:\n", file=sys.stderr)
        for i, f in enumerate(failures, 1):
            print(f"  {i}. {f}", file=sys.stderr)
        return 1

    total_checks = len(VIEWPORTS) * len(VIEWS) + 3
    print(f"✅ Mobile layout gate passed ({total_checks} view/viewport checks + 120% font-scale, 0 overflows, 0 JS errors).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
