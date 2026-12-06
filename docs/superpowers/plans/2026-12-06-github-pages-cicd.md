# GitHub Pages CI/CD Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a gated GitHub Actions CI/CD pipeline for GitHub Pages (`https://jrabara101.github.io/Archon-Descent/`) with syntax checks, 76+ Node unit tests, 8 cross-platform headless-Chrome smoke suites, pre-deploy production `dist/` sub-path verification, and post-deploy live URL verification.

**Architecture:** Keep `window.game` DEV-only (`src/components/GameStage.jsx`). Run the 8 existing Playwright suites against an isolated Vite dev server (`scripts/ci-smoke.mjs`) using a shared cross-platform Chrome launcher (`tests/browser.mjs`), and verify the production `dist/` bundle (mounted locally at `/Archon-Descent/`) plus the live GitHub Pages URL via pure DOM interaction (`scripts/verify-live.mjs`). Wire both `.github/workflows/ci.yml` and `.github/workflows/deploy.yml` through shared `package.json` scripts.

**Tech Stack:** Node.js 22 (`node:test`, `node:http`, ESM), Vite 6, `playwright-core` + system Chrome (Ubuntu `/usr/bin/google-chrome` in CI, Windows/macOS locally), GitHub Actions (`actions/checkout@v4`, `actions/setup-node@v4`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`).

**Spec:** `docs/superpowers/specs/2026-12-06-github-pages-cicd-design.md`

## Global Constraints

- `window.game` remains DEV-only — do not modify `src/`.
- Do not touch `.claude/settings.json` or pre-existing untracked files (`docs/Archons-Descent-12-Month-Plan.pdf`, `docs/research/`, two pre-existing spec docs, `playtest-hud-d12-warrior.png`).
- Do not push `origin/main` (pushes trigger production GitHub Pages deploy).
- Keep `feat/phase6-polish-codex` branch intact.
- Preserve existing `node tests/<suite>.mjs [url]` CLI on every updated test file.
- Never download Playwright browsers in CI; resolve pre-installed system Chrome cleanly on Linux, Windows, and macOS.

## Review Focus

1. **Trailing-slash normalization on live URLs:** GitHub Pages `page_url` may arrive with or without a trailing slash (`/Archon-Descent` vs `/Archon-Descent/`); relative probes (`favicon.png`, `.well-known/ory-verify.txt`) must resolve inside the sub-path, never at the domain root.
2. **Path traversal in local `--dist` static server:** `resolveSubpathFile` must reject `..` escapes and URL-encoded traversal so only files inside `dist/` can be served.
3. **Silent failure in `tests/critical.mjs`:** `tests/critical.mjs` currently omits `process.exit(1)` on failures/errors; CI must fail if any check in `critical.mjs` fails.
4. **Orphaned Vite processes on failure/interrupt:** `scripts/ci-smoke.mjs` must always tear down its child Vite server even when a test suite fails or throws.
5. **External font flakiness vs same-origin asset breakage:** `scripts/verify-live.mjs` must fail hard on any same-origin HTTP `>= 400` or failed request (JS, CSS, WebP art, favicon), while ignoring optional third-party Google Fonts hiccups.

---

### Task 1: Cross-Platform Chrome Launcher & Syntax Checker

**Files:**
- Create: `tests/browser.mjs`
- Create: `scripts/check-syntax.mjs`
- Create: `tests/ciHelpers.test.mjs`

**Interfaces:**
- Produces in `tests/browser.mjs`:
  - `resolveChromePath({ env?, platform?, exists? }?) -> string | undefined`
  - `buildLaunchOptions({ env?, platform?, exists?, headless?, args? }?) -> object`
  - `launchBrowser(opts?) -> Promise<Browser>`
- Produces in `scripts/check-syntax.mjs`:
  - CLI checking all `src/game/*.js` via `node --check`.

- [ ] **Step 1: Write failing unit tests in `tests/ciHelpers.test.mjs`**
  Test `resolveChromePath` (`CHROME_PATH` env override, Linux `/usr/bin/google-chrome`, Linux fallback `/usr/bin/chromium`, Windows `Program Files` Chrome, macOS Chrome, returns `undefined` when none exist) and `buildLaunchOptions` (adds `--no-sandbox` and `--disable-dev-shm-usage` when `env.CI` is truthy, omits them locally, preserves custom `args`).
- [ ] **Step 2: Run test to verify RED**
  Run: `node --test tests/ciHelpers.test.mjs`
  Expected: FAIL (module `tests/browser.mjs` not found).
- [ ] **Step 3: Implement `tests/browser.mjs` and `scripts/check-syntax.mjs`**
  Implement `resolveChromePath`, `buildLaunchOptions`, `launchBrowser` in `tests/browser.mjs` and cross-platform `node --check` runner in `scripts/check-syntax.mjs`.
- [ ] **Step 4: Run tests to verify GREEN**
  Run: `node --test tests/ciHelpers.test.mjs` and `node scripts/check-syntax.mjs`
  Expected: All unit tests PASS; syntax check PASS across all `src/game/*.js`.

---

### Task 2: Wire 8 Curated Smoke Suites & Create `scripts/ci-smoke.mjs`

**Files:**
- Modify: `tests/critical.mjs`, `tests/saves.mjs`, `tests/companions.mjs`, `tests/companionShops.mjs`, `tests/anvilRework.mjs`, `tests/merchantV2.mjs`, `tests/phase6Polish.mjs`, `tests/menageriePage.mjs`
- Create: `scripts/ci-smoke.mjs`

**Interfaces:**
- Consumes: `launchBrowser` from `tests/browser.mjs`.
- Produces: `scripts/ci-smoke.mjs` exporting `SMOKE_SUITES` and `parseSmokeArgs(argv)` plus CLI runner starting Vite on `--port` (default `5177`, `--strictPort`) and executing all 8 suites sequentially with guaranteed child teardown.

- [ ] **Step 1: Update the 8 curated test files to import `launchBrowser` from `./browser.mjs`**
  Replace each hardcoded `chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })` with `await launchBrowser()`.
- [ ] **Step 2: Fix `tests/critical.mjs` exit code**
  At the end of `tests/critical.mjs`, exit `1` if `!results.every(t => t.pass) || errors.length > 0`, else `0`.
- [ ] **Step 3: Implement `scripts/ci-smoke.mjs`**
  Spawn `node_modules/vite/bin/vite.js` with `process.execPath` on `127.0.0.1:<port>` (`--strictPort`), wait until HTTP 200 (30 s timeout), run each suite in `SMOKE_SUITES` sequentially with `url` argument, print per-suite timings and pass/fail summary, and kill the Vite child in `finally` / signal handlers.
- [ ] **Step 4: Verify `node scripts/ci-smoke.mjs` end-to-end**
  Run: `node scripts/ci-smoke.mjs`
  Expected: All 8/8 suites PASS, exit code 0, no orphan Vite process left behind.

---

### Task 3: Production `dist/` Sub-Path & Live URL Verifier (`scripts/verify-live.mjs`)

**Files:**
- Create: `scripts/verify-live.mjs`
- Modify: `tests/ciHelpers.test.mjs`

**Interfaces:**
- Consumes: `launchBrowser` from `tests/browser.mjs`.
- Produces in `scripts/verify-live.mjs`:
  - `normalizeBaseUrl(rawUrl) -> string`
  - `parseVerifyArgs(argv) -> { dist, url, mountPath, retries, delayMs, expectVersion, expectPkgVersion }`
  - `resolveSubpathFile(distDir, mountPath, requestPath) -> string | null`
  - `isSameOriginAsset(reqUrl, pageOrigin) -> boolean`
  - `createDistServer(distDir, mountPath) -> Promise<{ server, url, close }>`
  - `verifyUrl({ url, expectVersion, timeoutMs }) -> Promise<{ ok, checks, errors }>`
  - CLI entrypoint supporting `--dist`, `--url <url>`, `--mount <path>`, `--retries <n>`, `--delay-ms <ms>`, `--expect-version <v>`, `--expect-pkg-version`.

- [ ] **Step 1: Add failing unit tests to `tests/ciHelpers.test.mjs`**
  Test `normalizeBaseUrl` (adds trailing slash to `/Archon-Descent`, preserves existing `/`), `parseVerifyArgs` (`--dist`, `--url`, `--retries`, `--delay-ms`, `--expect-version`, `--expect-pkg-version`), `resolveSubpathFile` (maps `/Archon-Descent/` → `dist/index.html`, `/Archon-Descent/art/class-warrior.webp` → `dist/art/class-warrior.webp`, rejects `/` outside mount, rejects `../package.json` and `%2e%2e` traversal), and `isSameOriginAsset` (same-origin JS/WebP = true, `fonts.googleapis.com` = false).
- [ ] **Step 2: Run test to verify RED**
  Run: `node --test tests/ciHelpers.test.mjs`
  Expected: FAIL (`scripts/verify-live.mjs` not found).
- [ ] **Step 3: Implement `scripts/verify-live.mjs`**
  Implement pure helpers, in-process `createDistServer`, and `verifyUrl` (pure DOM checks: HTTP 200 on page + `favicon.png` + `.well-known/ory-verify.txt`; Title screen + What's New dismiss + optional version match; `#/hub`; `#/codex/companions` WebP images loaded; Title → Class Select → Warrior loadout `button[data-begin]` → Play `<canvas>` mounted with non-zero size; zero same-origin HTTP >= 400 / `requestfailed`, zero `pageerror` / `console.error`; retry/backoff wrapper for `--url`).
- [ ] **Step 4: Run unit tests + live `--dist` verification**
  Run: `node --test tests/ciHelpers.test.mjs`, `npm run build`, `node scripts/verify-live.mjs --dist --expect-pkg-version`
  Expected: All unit tests PASS and `--dist` sub-path verification PASS with exit code 0.

---

### Task 4: `package.json` Scripts & GitHub Actions Workflows (`ci.yml`, `deploy.yml`)

**Files:**
- Modify: `package.json`
- Modify: `.github/workflows/ci.yml`
- Modify: `.github/workflows/deploy.yml`

**Interfaces:**
- Consumes: `scripts/check-syntax.mjs`, `scripts/ci-smoke.mjs`, `scripts/verify-live.mjs`.
- Produces: npm scripts (`check:syntax`, `test:unit`, `test:smoke`, `verify:dist`, `verify:live`, `test`) and GitHub Actions workflows (`CI`, `Deploy to GitHub Pages`).

- [ ] **Step 1: Add CI/CD scripts to `package.json`**
  Add `check:syntax`, `test:unit`, `test:smoke`, `verify:dist`, `verify:live`, and `test`.
- [ ] **Step 2: Update `.github/workflows/ci.yml`**
  Triggers: `pull_request`, `push` (`branches-ignore: [main]`), `workflow_dispatch`. Add `permissions: { contents: read }`, `concurrency`, `timeout-minutes: 15`, and steps: `npm ci` → `check:syntax` → `test:unit` → `test:smoke` → `build` → `verify:dist` → upload `dist`.
- [ ] **Step 3: Update `.github/workflows/deploy.yml`**
  Triggers: `push` (`branches: [main]`), `workflow_dispatch`. Set `concurrency: { group: pages, cancel-in-progress: false }`.
  - `build`: same gate as `ci.yml` + `actions/upload-pages-artifact@v3`.
  - `deploy`: `needs: build`, outputs `page_url: ${{ steps.deployment.outputs.page_url }}`, runs `actions/deploy-pages@v4`.
  - `verify-live`: `needs: deploy`, `timeout-minutes: 10`, checks out repo, `setup-node@v4` + `npm ci`, runs `npm run verify:live -- --url "${{ needs.deploy.outputs.page_url }}" --retries 8 --delay-ms 10000 --expect-pkg-version`.
- [ ] **Step 4: Validate workflow YAML & run full local pipeline**
  Run: `npm run check:syntax`, `npm run test:unit`, `npm run test:smoke`, `npm run build`, `npm run verify:dist -- --expect-pkg-version`.
  Expected: Every stage PASS with zero errors.

---

### Task 5: Code Review & Clean Commits

- [ ] **Step 1: Dispatch fresh `pro` reviewer over the whole CI/CD diff**
  Check spec compliance, GitHub Actions YAML correctness, cross-platform edge cases, and security/path-handling.
- [ ] **Step 2: Fix any Critical/Important review findings and re-run full verification**
- [ ] **Step 3: Commit only CI/CD spec, plan, scripts, tests, `package.json`, and `.github/workflows/`**
  Leave `.claude/settings.json` and pre-existing untracked files untouched, and do NOT push `origin/main`.
