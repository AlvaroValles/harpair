# How Harpair works

The terminal and browser share a comparison engine. It reads two observations of HTTP activity without replaying requests or contacting the recorded endpoints.

```text
A.har + B.har → parseHar × 2 → compare ┬→ lookup (private origin and path)
                                      └→ report → validate → analyze → UI / Markdown
                                            ↑  ↓                ↑
                                    portable JSON v1/v2   pairOccurrences
```

## From files to a report

1. **Read the files.** [The CLI](../bin/harpair.js) checks for regular files and bounds reads, including a one-byte growth probe. [The browser](../src/app.js) checks file size before reading an ArrayBuffer. Both reject malformed UTF-8. [Controlled error messages](../src/messages.js) avoid echoing paths or parser excerpts. Each file has a 20 MiB limit.
2. **Parse privately.** [The core](../src/core.js) keeps normalized origin, path, query, method, status and two timing measurements for HTTP(S) requests. A recognized non-HTTP entry becomes a single `null` slot so later references retain their original file positions. A WeakMap associates these rows with an opaque handle that exposes only counts. This helps avoid accidental serialization. JavaScript running in the same context still needs to be trusted.
3. **Project onto a small schema.** The comparator assigns sequential origin and route IDs while walking A, then B. It constructs new rows from bounded numbers, fixed method names and nulls. The separate local lookup can display origins and paths. Only the report can be exported. A comparison with any skipped entry uses v2. Otherwise the writer keeps v1 for older readers.
4. **Validate and analyze.** JSON import checks the shape, ranges and aliases, then compares the input against canonical re-encoding to catch hidden duplicate keys. [Analysis](../src/analysis.js) groups rows by route, pairs occurrences, computes medians and sorts signals. It keeps original entry numbers even when the display order changes. Signals are derived by the reader, so different Harpair releases can interpret the same v1 report differently. See [the format and migration example](format.md).
5. **Present the evidence.** The browser paginates file positions, route groups and pairs independently. It uses text nodes for local paths and conceals them before opening export or help. [Language selection](../src/language.js) changes the browser interface and [Markdown](../src/report.js). The CLI accepts `--lang es` or `--lang en`. JSON remains identical across languages.

## Query variants

The CLI projects one view according to `--exact`. In an original browser session, `compareViews` projects both views and compares their numeric route IDs at each file position. If a single default route maps to multiple exact routes, the browser marks that group and its parts. It can then switch views without retaining query values in the results. A selected tile stays anchored to its capture side and original position. Its route ID may change.

Only the chosen grouping enters the export. An imported report has no alternate grouping, variant map or path lookup. Recomputing a different grouping requires the original HARs. Export previews include all routes regardless of filters.

## Pairing cost and limits

[The pairing algorithm](../src/pairing.js) works independently per route. Equal counts pair by position. If one side is empty, every occurrence on the other side is unpaired. Otherwise, the algorithm places every row from the shorter sequence into the longer sequence in order. It maximizes the count of equal, known statuses. Timestamps, duration and wait never influence pairing.

For a route with counts `m` and `n`, the dynamic programming table needs `(min(m,n) + 1) × (abs(m−n) + 1)` cells. A cell holds the best remaining score after pairing some requests and skipping some excess rows. When pairing now and skipping ahead are equally good, the earlier pairing wins and the result is marked ambiguous.

If the table would exceed `64 × (m + n)` cells, the algorithm instead matches equal known statuses from the start, then the end, and pairs the middle by position. This approximation is always marked ambiguous. With 10,000 entries per input, the combined score tables across routes are bounded by 1,280,000 16-bit cells, or 2,560,000 bytes per analysis. [Pairing tests](../test/pairing.test.js) check small sequences against exhaustive placements and exercise the fallback.

Projection uses hash maps and takes expected linear time in input size. For N entries, the table cap keeps pairing work linear overall. Median and route sorts can take O(N log N). The app also holds decoded documents, normalized strings, views and output in memory. Parsing and analysis are synchronous. Large captures can pause the interface and the score table bound covers only one part of total memory.

## Build and distribution

[build.js](../scripts/build.js) combines the JavaScript modules, [HTML](../src/index.html), [CSS](../src/style.css), [mark](images/mark.svg) and [two fictional captures](../examples/). The supported module subset is one-line named imports and top-level export declarations. A syntax check catches name collisions. The resulting `Harpair.html` needs no module server. Its Content Security Policy pins the embedded script and stylesheet by SHA-256 and blocks application network connections. A modified document could also change its policy. Use a trusted distribution source and read [the security model](../SECURITY.md).

- `npm run build` regenerates the tracked HTML. Edit the source and review the generated diff. Use `node scripts/fixtures.js` only when intentionally regenerating the synthetic HARs. Review the corresponding English and Spanish Markdown and JSON fixtures and refresh screenshots if the output changes.
- `npm run pages` stages just the identical HTML as `dist/pages/index.html`. This [local build](../scripts/pages.js) performs no deployment. A hosted visit involves an initial request to the web host. File processing remains in the browser.
- `npm run package` [checks the tarball inventory](../scripts/package.js), installs it offline and verifies its version and demo outputs. The versioned release directory contains the HTML, CLI tarball and SHA-256 checksums. No package is published.
