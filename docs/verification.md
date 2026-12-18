# Verification record · Harpair 0.2.0

## What was tested

The owner personally tested **0.2.0-rc.1** and reported that all checks performed were satisfactory. The owner did not specify a platform or checklist for that test. The earlier **0.1.0** Windows 11 check covered the downloaded HTML and demo. The 0.2.0 preparations changed version metadata, distribution, help materials and page discovery metadata. The comparison engine, UI logic and CLI code are identical to the validated candidate.

### Release candidate on GitHub Actions

All five jobs in one manual run of the [CI workflow](../.github/workflows/ci.yml) passed. This matrix covers the release candidate. The separate local checks below cover the 0.2.0 build.

| Runner | Successful work |
| --- | --- |
| Ubuntu, Node 22 and 24 (two jobs) | Offline install, Pages build, HTML parity, Node tests and package |
| macOS, Node 24 | Same checks |
| Windows, Node 24 | Same checks |
| Ubuntu, Playwright Chromium | Standalone file navigation and simulated HTTPS Pages flows |

### Local checks during 0.2.0 preparation

| Check | Result |
| --- | --- |
| Linux x86-64, Node 22.0.0 and 24.22.3 | 37 passed on each version, 0 failed, 0 skipped. Includes child-process CLI checks, bilingual output, marker exclusion, v1/v2 validation, ordered alignment against exhaustive small sequences, limits and fixture parity. |
| Chromium 156.0.8078.79 on Linux, Playwright Python 1.62.0 | Offline UI checks passed. Managed Chromium blocks direct file navigation, so Cloud used in-memory HTML. The separate GitHub runner tested file navigation. |
| Simulated Pages navigation | English and Spanish sessions each made one intercepted initial document request. No subsequent request, WebSocket, marker in export or marker in browser storage was observed. This is a simulation, not a live site. |
| Automated accessibility | 16 axe-core 4.10.3 scans passed across start, help, results and export in four language/viewport combinations. These scans are limited to the configured WCAG tags. They do not establish conformance. |
| npm 11.19.1 | Inventory check, isolated offline installation, version and demo outputs, SHA-256 verification. Local Pages, release and repository HTML matched byte for byte. |

The [benchmark](../scripts/bench.js) parses two synthetic 10,000-entry HARs, projects a report, serializes and reads it back and generates Markdown. For the release candidate on Node 24.22.3, the median of five measured runs after one warm-up was **120.5 ms** with one repeated route and **132.5 ms** with 10,000 routes per capture. The captures share routes. These are small records at the entry limit. The benchmark excludes file I/O, fixture creation and rendering. Treat this as one observation on shared hardware.

## Reproduce the checks

From the repository root with Node 22+ and npm, run the following.

```sh
npm ci --ignore-scripts --offline --no-audit --no-fund
npm run pages
git diff --exit-code -- Harpair.html
npm test
npm run bench
npm run package
(cd dist/harpair-0.2.0 && sha256sum -c SHA256SUMS)
```

For browser checks only, use Python 3.12 and Playwright 1.62.0. The regular CI path uses Playwright Chromium and direct local-file navigation.

```sh
python -m pip install playwright==1.62.0
python -m playwright install chromium
python scripts/browser.py
python scripts/regression.py
```

This Cloud instance already provided Python, Playwright, Chromium and FFmpeg. We ran the following variant. The optional accessibility tool lives only in the ignored audit directory and is never embedded in the product. Omit `--screens` and the GIF command to leave documentation images untouched.

```sh
python scripts/browser.py --chromium /usr/bin/chromium --memory --screens
sh scripts/demo.sh
python scripts/regression.py --chromium /usr/bin/chromium
npm install --prefix .artifacts/audit --cache .artifacts/npm-cache --ignore-scripts --no-audit --no-fund axe-core@4.10.3
python scripts/accessibility.py --chromium /usr/bin/chromium --screens
```

[Browser tests](../scripts/browser.py) compare downloads to CLI fixtures, import JSON, check invalid import cleanup and inspect overflow at 320, 390, 701, 821, 1,024 and 1,440 CSS pixels. A separate Playwright recorder generates HARs against intercepted synthetic responses (200 and 503). The [Pages regression suite](../scripts/regression.py) verifies the two languages, query changes, keyboard focus, mixed traces and export safety. The [accessibility script](../scripts/accessibility.py) checks axe results and viewport width.

## Limits

Viewports are simulated. The automated checks do not cover the Windows or macOS browser UI, Safari, Firefox, physical phones, screen readers or customer data. A separate Codex review of the candidate exercised 420 selection checks with synthetic data. This work does not constitute a third-party security assessment. No public deployment was used in these checks.

## Check a public deployment

After publishing a release, run **Verify public delivery** with the SHA-256 of the independently reviewed `SHA256SUMS` file. This manual workflow checks the production site in two fresh Chromium sessions. It compares the response bytes with the checked-out HTML before running the [browser exercises](../scripts/regression.py) with invented captures. Only the initial anonymous document request is allowed. To run just the browser check locally with Playwright Chromium installed, use `python scripts/public_site.py`. This contacts GitHub Pages.

The workflow also checks the three public download URLs without credentials, validates the checksums and compares the downloaded HTML with the site. Both the browser tests and the downloads must succeed.
