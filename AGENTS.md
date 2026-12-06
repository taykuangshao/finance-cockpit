# Repository Governance Rules (`taykuangshao/finance-cockpit`)

All AI coding assistants and contributors working in this **PUBLIC** GitHub Pages repository MUST follow these rules:

## 1. Strict Zero-Data / Zero-PII Policy
- This repository is **PUBLIC**. Never commit Google Sheet/Drive IDs, Apps Script `/exec` URLs, tokens, personal names, bank account numbers, card last-4 digits, or real financial numbers.
- All user data flows strictly client-side in the browser via the token-authenticated Apps Script JSON bridge stored in `localStorage`.

## 2. Replace, Don't Accumulate (Canonical Static PWA Allowlist)
- Keep this app as a clean, zero-build static PWA (`index.html`, `manifest.json`, `icon.svg`, `README.md`).
- Never add `index_v2.html`, backup files, or duplicate assets. Modify `index.html` in place — Git history preserves every prior design.

## 3. Mandatory Pre-Push Gate
- `.githooks/pre-push` runs automatically before every `git push` (configured via `.agents/environment.json`) and blocks any unlisted files or accidental PII/ID leaks.

## 4. Branch-First & Review Before Push (Default Workflow)
- **Never commit or push directly to `main`.** Always create a descriptive branch (e.g., `feat/...`, `fix/...`, `chore/...`) and commit changes locally on that branch.
- **Do NOT run `git push` automatically.** Present a clear summary of the branch name, changed files, and check results, and wait for explicit user approval before pushing to GitHub or merging to `main`.

