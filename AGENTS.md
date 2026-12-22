# Repository Governance Rules (`taykuangshao/finance-cockpit`)

All AI coding assistants and contributors working in this **PUBLIC** GitHub Pages repository MUST follow these rules:

## 1. Strict Zero-Data / Zero-PII Policy
- This repository is **PUBLIC**. Never commit Google Sheet/Drive IDs, Apps Script `/exec` URLs, tokens, personal names, bank account numbers, card last-4 digits, or real financial numbers.
- All user data flows strictly client-side in the browser via the token-authenticated Apps Script JSON bridge stored in `localStorage`.

## 2. Replace, Don't Accumulate (Canonical Static PWA Allowlist)
- Keep this app as a clean, zero-build static PWA (`index.html`, `styles.css`, `js/{core,charts,actions,app}.js`, `js/tabs/*.js`, `manifest.json`, `icon.svg`, `README.md` — strictly allowlisted in `.githooks/pre-push`).
- Never add `index_v2.html`, backup files, or duplicate assets. Modify canonical files in place — Git history preserves every prior design.

## 3. Mandatory Pre-Push & CI Gate
- `.githooks/pre-push` runs automatically before every `git push` (configured via `.agents/environment.json`) and blocks any unlisted files, accidental PII/ID leaks, or mobile layout regressions (via `.githooks/check_mobile.py`).
- `.github/workflows/mobile-check.yml` enforces the exact same gate on every push to `main` and pull request. Never bypass it with `--no-verify`.

## 4. Branch-First & Review Before Push (Default Workflow)
- **Never commit or push directly to `main`.** Always create a descriptive branch (e.g., `feat/...`, `fix/...`, `chore/...`) and commit changes locally on that branch.
- **Do NOT run `git push` automatically.** Present a clear summary of the branch name, changed files, and check results, and wait for explicit user approval before pushing to GitHub or merging to `main`.

## 5. Mobile-First Layout Contract (Why & How)
Finance Cockpit is used primarily on mobile phones as a standalone PWA. Past updates broke mobile viewing when wide filter bars or extra tabs pushed the page past `375px` and forced horizontal scrolling to reach `Cover` (Insurance). Keep these invariants intact:
- **Hard cap of 6 primary tabs in `#mainTabs`:** Adding a 7th item into `grid-cols-6` either wraps into a double-height bottom bar or clips the rightmost tab on `360px–390px` phones. Secondary utility views (like `Docs`) belong in the top header (`#btnDocs`) or as sub-tabs.
- **Keep the sticky bottom bar below `md` (`768px`) and protect grid cells with `min-w-0`:** Switching to the single-row top pill rail at `640px` (`sm:`) forces 6 full-label pills (`~607px`) into a `592px` container, making `Insurance` scroll horizontally. Using `min-w-0` + `truncate` inside `grid-cols-6` ensures `1fr` tracks never expand past the viewport under iOS/Android larger text sizes.
- **Never put `shrink-0` on flexible control groups (`rightHtml`, filter bars, toolbars):** A `shrink-0` wrapper around a `segmentedControl` refuses to shrink below its single-line width (e.g. `408px`), overflowing every phone viewport. Always pair control wrappers with `max-w-full min-w-0` and `flex-wrap`.
- **Every responsive `flex-row` toolbar must allow wrapping (`flex-wrap`):** Side-by-side segmented controls without `flex-wrap` overflow mid-width screens (`640px–768px`).
- **Keep `overflow-x: clip` on `html, body` (never `hidden`):** `clip` prevents accidental document widening while preserving `position: sticky` and `fixed` bottom navigation on iOS Safari.

