<p align="center"><img src="docs/images/mark.svg" width="64" alt=""></p>
<h1 align="center">Harpair</h1>
<p align="center"><strong>Compare two HAR files offline. Find the request that changed.</strong></p>
<p align="center"><a href="https://alvarovalles.github.io/harpair/">Try in your browser</a> · <a href="https://github.com/AlvaroValles/harpair/releases/latest/download/Harpair.html">Download HTML</a> · <a href="docs/es/guia.md">Guía en español</a> · <a href="examples/report.md">Sample report</a> · <a href="#terminal">CLI</a> · <a href="SECURITY.md">Privacy</a></p>

A checkout works in one browser session and fails in another. Harpair compares the two HTTP archives (HARs) on your device. It highlights new errors, slower requests and extra calls, even when a route appears more than once.

**Share a diagnosis without handing over the captures.** A teammate can open the exported JSON and ask “What happened at B, entry 8?” You can look up the route on the original device. Both of you see the status sequence, the timing difference and where the match is uncertain. Reports omit URLs, cookies, headers and bodies. Review timings and activity patterns before sharing.

![The Harpair demo compares two checkouts, highlights two 503 responses and previews an export](docs/images/demo.gif)

## Try it in a minute

1. Open [Harpair in a browser](https://alvarovalles.github.io/harpair/) or [download the standalone file](https://github.com/AlvaroValles/harpair/releases/latest/download/Harpair.html) and open it locally. No installation or account required. [Release files and checksums](https://github.com/AlvaroValles/harpair/releases/latest).
2. Select **Try demo**. Route **R07** changed from one 200 to two 503 responses. Median duration rose from 180 to 1,200 ms. The second 503 at `B #8` has no partner in the chosen alignment. Either 503 could match the original call. A repeat alone cannot prove a retry.
3. Choose **Export report → JSON → Download**, then **Open report**. The report reopens without the HARs or the private path lookup. Switch between **EN** and **ES** at any time.

[Start screen](docs/images/start.png) · [Desktop comparison](docs/images/comparison.png) · [Mobile layout](docs/images/mobile.png) · [Portable JSON](examples/report.json) · [Informe en español](examples/report.es.md)

## Is it really a slowdown?

In the demo, select **Query variants** from the route filter. **R04** takes 440 ms longer. Turn on **Match query strings** and ten routes become eleven. Those requests referred to two different carts. The apparent slowdown disappears because there is no longer a matched pair.

This check runs on the original device. It keeps the selected request in view even if its route ID changes. A shared JSON report contains only the chosen grouping. Someone reading it cannot switch to the other grouping or recover the parameters.

## Use your own files

In Developer Tools → Network, clear the log, reproduce a successful action and export a HAR. Repeat with the failing action. Load the working capture into A and the incident into B. Use only data you have permission to inspect.

| Question | Where to look |
| --- | --- |
| Which call first changed from 100–399 to 400–599? | The headline and highlighted request pair. Unmatched errors are counted separately. |
| Was an extra call inserted? | Filter by **Repeated** and inspect request pairs. When counts differ, Harpair uses order and status to estimate matches and flags ties. |
| Which original entry should I inspect? | Click a sequence cell. File positions start at 1. Cells in the same column can represent different routes. |
| What should I send to support? | Review Markdown for a ticket or JSON for interactive analysis. Filters only change the view. Every route is exported. |

**Review every export.** Harpair creates new records from a fixed set of fields. URLs, filenames, headers, payloads and wall-clock timestamps stay out. Route and origin numbers, methods, order, status codes and timings can still identify activity. Use the same Harpair version when comparing interpretations. [Security model](SECURITY.md)

## Terminal

Node.js 22+ runs the CLI directly from the checkout. The browser app and CLI use the same analysis code.

```sh
node bin/harpair.js demo
node bin/harpair.js compare examples/baseline.har examples/incident.har --exact
node bin/harpair.js read examples/report.json --lang es
```

Add `--json` for portable output. Only redirect to an unused filename. On Windows use `cmd.exe` or PowerShell 7.4+ for [UTF-8 redirection](docs/format.md#try-a-round-trip). The shell can truncate a file before the CLI starts. Exit codes are 0 for a valid comparison (including HTTP errors), 1 for input or I/O errors and 2 for usage errors. Use regular files.

To try a packaged CLI, run `npm run package` and install the archive in an empty directory.

```sh
npm install --offline --ignore-scripts --no-audit --no-fund --prefix .artifacts/trial ./dist/harpair-0.2.0/harpair-0.2.0.tgz
```

Try `.artifacts/trial/node_modules/.bin/harpair demo` in a POSIX shell. On Windows use the corresponding `harpair.cmd`.

## Limits

- UTF-8 JSON, 20 MiB and 10,000 entries **per file**. At least one HTTP(S) request per capture. Supported non-HTTP entries such as WebSocket and data URLs leave numbered gaps. Unknown schemes and malformed HTTP URLs fail with an entry number.
- Requests match on method, origin and path, optionally query strings. Headers and bodies are never compared. Path IDs and extra calls can change the interpretation.
- A slowdown needs both +200 ms and 1.5× the baseline median. Status 0 means unknown. The evidence cannot establish root cause.
- Files are read into memory. For sensitive captures, use a trusted standalone copy offline. On the web the host receives the initial page request. Harpair does not upload the captures.
- See [tested environments and gaps](docs/verification.md) before relying on a particular browser or OS.

## Feedback

[Report a bug](https://github.com/AlvaroValles/harpair/issues/new?template=bug.yml) or [suggest an improvement](https://github.com/AlvaroValles/harpair/issues/new?template=feature.yml) in English or Spanish. Use invented examples only. **For security or privacy issues, follow the [private reporting instructions](SECURITY.md#reporting-safely).**

For collaborations, business proposals and job opportunities, contact [alvarovalles.dev@gmail.com](mailto:alvarovalles.dev@gmail.com). Please keep support requests in Issues and use the private channel for vulnerabilities.

## Development

```sh
npm ci --ignore-scripts --offline --no-audit --no-fund
npm run pages
npm test
npm run bench
npm run package
```

The build produces a standalone HTML file and an identical isolated Pages entry point. The packager checks the CLI archive through an offline installation. These commands do not publish anything.

[Architecture](docs/architecture.md) · [Report format](docs/format.md) · [Contributing](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Changes](CHANGELOG.md)

## Project and license

[AlvaroValles](https://github.com/AlvaroValles) initiated Harpair and personally tested the 0.2.0 release candidate. Codex assisted with research, code, tests, artwork and documentation. [Project status](PROJECT_STATE.md)

Harpair is licensed under the [Apache License 2.0](LICENSE).
