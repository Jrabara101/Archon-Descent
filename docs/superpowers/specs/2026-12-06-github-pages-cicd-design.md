# GitHub Pages CI/CD Pipeline — Short Design

Date: 2026-12-06  
Target: `https://jrabara101.github.io/Archon-Descent/` (GitHub Actions + GitHub Pages)  
Scope: Small change (workflows, cross-platform browser launcher, CI smoke & live URL verifiers, npm scripts).

## Intent & Why

Harden the existing starter GitHub Actions workflows ([.github/workflows/ci.yml](../../../.github/workflows/ci.yml) and [.github/workflows/deploy.yml](../../../.github/workflows/deploy.yml)) so every PR and push to `main` is verified with real unit tests, headless Chrome gameplay smoke tests, and a production sub-path bundle check before deploying to GitHub Pages — followed by a post-deploy verification against the live URL.

## Key Constraints Discovered in the Repo

- `window.game` is intentionally DEV-only (`if (import.meta.env.DEV) window.game = engine` in `src/components/GameStage.jsx`), and existing Playwright scripts in `tests/*.mjs` also import `/src/game/*.js` directly. Therefore:
  - Existing engine/UI Playwright suites must run against the Vite dev server (`npx vite`), not `vite preview`.
  - Production `dist/` and live GitHub Pages checks must drive the real user-facing DOM only (no `window.game` exposure in production).
- All 37 existing browser tests hardcode Windows Chrome (`C:/Program Files/Google/Chrome/Application/chrome.exe`), which fails on `ubuntu-latest` CI runners (where `/usr/bin/google-chrome` is pre-installed).
- GitHub Pages serves this repository at the `/Archon-Descent/` sub-path (`vite.config.js` uses `base: './'`, with `public/.nojekyll` and `public/.well-known/ory-verify.txt`).

## Goals, Non-Goals & Anti-Goals

- **Goals:**
  - Block broken PRs and broken `main` deploys with syntax checks, all 76 Node unit tests, 8 curated headless-Chrome smoke suites, and a built `dist/` sub-path smoke check.
  - Auto-deploy `dist/` to GitHub Pages on `push: main` (and `workflow_dispatch`) only after all gates pass.
  - Verify the live GitHub Pages URL after deploy (HTTP 200, relative JS/CSS/WebP art assets, `.well-known/ory-verify.txt`, Title → Hub → Codex → Play canvas boot, zero `pageerror` / console errors).
  - Run identically locally (Windows/macOS/Linux) and on `ubuntu-latest` via clean `npm` scripts.
- **Non-Goals:** Custom domain (`CNAME`), Android APK build job, fixing the 4 unrelated pre-existing legacy test scripts (`low.mjs`, `passives.mjs`, `high.mjs`, `playtest.mjs`), changing game source under `src/`, or auto-pushing `origin/main`.
- **Anti-Goals:** Exposing `window.game` in production builds; cancelling an active GitHub Pages deployment mid-publish; downloading Playwright browser binaries when system Chrome is already installed on the runner.

## Approaches Considered

1. **Approach 1 — Gated Auto-Deploy + Browser Smoke + Live URL Check (Selected):** Runs syntax, Node unit tests, curated Playwright smoke tests against Vite dev, production `dist/` sub-path check, GitHub Pages deploy, and post-deploy live URL verification. ~2–3 min per deploy; catches bundle, sub-path, and gameplay regressions automatically.
2. **Approach 2 — Fast Unit + Build Gate Only:** Adds only Node unit tests and a `curl` HTTP 200 check (~45 s), but misses React mount errors, broken relative assets, and UI regressions.
3. **Approach 3 — Full Browser Gate with Manual / Tag-Only Deploy:** Same checks as Approach 1, but drops `push: main` auto-deploy in favor of manual/tag releases.

## Design

1. **Cross-platform Chrome helper (`tests/browser.mjs`)** — *[our call]*:
   - Exports `resolveChromePath()` and `launchBrowser(opts)`.
   - Checks `process.env.CHROME_PATH`, then Linux (`/usr/bin/google-chrome`, `/usr/bin/chromium`, `/usr/bin/chromium-browser`), Windows (`Program Files` / `Program Files (x86)`), and macOS Chrome paths; falls back to Playwright default if none exist.
   - Adds `--no-sandbox` and `--disable-dev-shm-usage` automatically when `process.env.CI` is truthy.
   - Update the 8 curated CI smoke suites (`critical.mjs`, `saves.mjs`, `companions.mjs`, `companionShops.mjs`, `anvilRework.mjs`, `merchantV2.mjs`, `phase6Polish.mjs`, `menageriePage.mjs`) to use `launchBrowser()`, keeping their existing `node tests/<name>.mjs [url]` CLI untouched.

2. **Dev-server Playwright smoke runner (`scripts/ci-smoke.mjs`)** — *[our call]*:
   - Starts `vite` on an isolated port (`5177` by default, `--strictPort`), polls until ready, runs the 8 curated suites sequentially against `http://127.0.0.1:5177/`, prints a clear summary, guarantees child process teardown on pass/fail/signal, and exits non-zero on any failure.

3. **Production `dist/` & Live URL verifier (`scripts/verify-live.mjs`)** — *[our call]*:
   - Supports two modes:
     - `--dist`: mounts local `dist/` at `/Archon-Descent/` on an ephemeral in-process Node HTTP server so `base: './'` sub-path asset resolution is verified before deploy.
     - `--url <url>`: verifies the live GitHub Pages URL (with retry/backoff via `--retries 8 --delay-ms 10000` to absorb GitHub Pages CDN propagation, plus optional `--expect-version <ver>`).
   - Assertions (pure DOM, zero `window.game` dependency):
     - Target page, `favicon.png`, and `.well-known/ory-verify.txt` respond HTTP 200.
     - Zero same-origin failed HTTP responses (`>= 400`) or `requestfailed` errors (external font requests ignored if offline/blocked).
     - Zero `pageerror` and zero `console.error` events.
     - Real user journey: Title renders (`data-route="title"`), dismiss `"What's new"` modal if shown, verify version matches `--expect-version` when passed, visit `#/hub` and `#/codex/companions` (at least one `.webp` art image loads with `naturalWidth > 0`), start a Warrior run from Title → Class Select → Play (`data-route="play"`), dismiss How-to-Play modal if shown, verify `<canvas>` has `width > 0 && height > 0`.

4. **`package.json` scripts** — *[our call]*:
   - `check:syntax`: syntax-check all `src/game/*.js` via Node (`node scripts/check-syntax.mjs` — cross-platform instead of bash `for` loop).
   - `test:unit`: `node --test tests/*.test.mjs`.
   - `test:smoke`: `node scripts/ci-smoke.mjs`.
   - `verify:dist`: `node scripts/verify-live.mjs --dist`.
   - `verify:live`: `node scripts/verify-live.mjs`.
   - `test`: `npm run check:syntax && npm run test:unit`.

5. **GitHub Actions workflows**:
   - **`.github/workflows/ci.yml`** (`pull_request`, `push` ignoring `main`, `workflow_dispatch`): `timeout-minutes: 15`, per-ref concurrency cancel-in-progress, runs `npm ci` → `check:syntax` → `test:unit` → `test:smoke` → `build` → `verify:dist`, uploads `dist` artifact (7 days).
   - **`.github/workflows/deploy.yml`** (`push` to `main`, `workflow_dispatch`): `concurrency: { group: pages, cancel-in-progress: false }` (never interrupts an active live deploy).
     - `build` job (`timeout-minutes: 15`): runs the exact same gate as `ci.yml`, then `actions/upload-pages-artifact@v3` (`path: dist`).
     - `deploy` job (`needs: build`): `actions/deploy-pages@v4`, exposes `outputs.page_url`.
     - `verify-live` job (`needs: deploy`, `timeout-minutes: 10`): runs `node scripts/verify-live.mjs --url "${{ needs.deploy.outputs.page_url }}" --retries 8 --delay-ms 10000 --expect-version "<package.json version>"`.

## Left to Implementation Plan

- Exact CLI flag parsing and error messages in `scripts/check-syntax.mjs`, `scripts/ci-smoke.mjs`, and `scripts/verify-live.mjs`.
- Local verification of every npm script (`check:syntax`, `test:unit`, `test:smoke`, `build`, `verify:dist`) and unit tests for `resolveChromePath` / CLI helpers.
