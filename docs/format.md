# Harpair report formats v1 and v2

A report describes two HTTP captures in file order. **A** is the baseline. **B** is the incident. Send the JSON when the recipient needs to inspect individual requests. Use Markdown for a shorter discussion in a ticket. Only JSON can be reopened.

## Try a round trip

From the repository root, run these commands with Node.js 22 or later. Choose an unused output filename. Shell redirection can overwrite existing files. On Windows, use Command Prompt (`cmd.exe`) or PowerShell 7.4+ to preserve UTF-8 bytes when redirecting CLI output. Windows PowerShell 5.1 can write UTF-16, which Harpair rejects.

```sh
node bin/harpair.js compare examples/baseline.har examples/incident.har --json > trial.json
node bin/harpair.js read trial.json --lang es
node bin/harpair.js compare examples/baseline.har examples/incident.har --exact
```

The first command writes a portable JSON report. The second reopens it and prints [Spanish Markdown](../examples/report.es.md). The CLI defaults to [English](../examples/report.md). Switching languages leaves the JSON unchanged.

In the demo, **R07** has a **200 at A #7** and two **503s at B #7 and B #8**. Its median duration rises from 180 to 1,200 ms. Either 503 could correspond to the 200. Harpair shows the earliest pairing and marks the result as ambiguous. To investigate the unpaired 503, ask the person with the original HAR to check entry 8 in B.

The last command includes query strings in matching. The two requests at position 4 now belong to separate routes. The route count rises from 10 to 11 and an apparent slowdown becomes a missing route and an added route.

## From HAR to route IDs

Each file must be UTF-8 JSON, at most **20 MiB** (20,971,520 bytes), including an optional leading byte order mark. Each HAR needs a `log.entries` array with 1 to 10,000 entries and at least one HTTP(S) request. Harpair uses only a subset of HAR fields. A missing response or time can still produce a useful comparison.

1. Process A, then B, in file order. References start at 1 in each capture. There is no timestamp sort. A column in the browser sequence identifies a file position. Entries at that position can belong to different routes.
2. Parse `request.url` as an absolute URL using the platform's [URL parser](https://url.spec.whatwg.org/). Recognized non-HTTP entries keep a gap at their file position. They contribute no method, status or timing. Unrecognized schemes, malformed URLs and invalid HTTP method tokens reject the capture with an entry number.
3. For HTTP(S), assign each origin an alias such as **H01**. Scheme, hostname and non-default port matter. Hostname case and explicit default ports normalize away. Group requests by the case-sensitive `request.method` token, origin and parsed pathname. Path IDs and trailing slashes can separate otherwise similar requests.
4. Assign each group a route alias such as **R01**. In the default mode, the query string is ignored. With `--exact`, the serialized URL search string joins the group key. Parameter order matters. Neither mode compares credentials, fragments, headers or bodies.

The recognized skipped schemes are `data:`, `blob:`, `file:`, `filesystem:`, `ws:`, `wss:`, `ftp:`, `about:`, `chrome:`, `chrome-untrusted:`, `chrome-extension:`, `moz-extension:`, `resource:`, `edge:`, `devtools:` and `safari-web-extension:`. A dash in the sequence marks a skipped entry. A question mark represents an HTTP(S) entry whose status is unknown.

### Query variants

Use **Query variants** in the route filter and toggle **Match query strings** in the original browser session. The count of routes with different queries tells you how many default groups split into multiple exact routes. For example, two page numbers may represent different operations, while a rotating nonce can split the same operation. In the demo, select A #4 and switch modes. Its original position stays selected while the corresponding B request becomes a separate route.

An export includes only the selected grouping. Neither the query values nor the map between modes are exported. Imported reports cannot switch modes. Cite the capture side and file position when comparing across modes, since route numbers can change.

### Pairing repeated requests

Within each route, Harpair keeps every occurrence in file order. Pair numbers in the detail view belong to that route. Each `#` reference still points to the original HAR entry.

- **Equal counts** pair by order. When only one capture has the route, every entry on that side is unmatched.
- **Unequal nonzero counts** use the order-preserving placement of the shorter sequence that maximizes equal known statuses. Status 0 earns no match credit. If several placements tie, Harpair marks the pairing ambiguous and chooses the earliest one.
- **Large imbalances** use a bounded approximation that anchors a matching prefix and suffix, then pairs the middle by order. This always carries an ambiguity warning. See the [cost limit](architecture.md#pairing-cost-and-limits).

A unique placement is still an estimate. The algorithm can prefer a later success over a failed attempt, and equal counts can hide insertions and deletions. Inspect the unmatched entries too. Timing never affects which requests pair.

## Portable JSON

A minimal synthetic export in compact form follows.

```json
{"version":1,"exact":false,"a":[{"route":1,"host":1,"method":"GET","status":200,"ms":150,"wait":90}],"b":[{"route":1,"host":1,"method":"GET","status":503,"ms":400,"wait":null}]}
```

The root fields in order are `version` (1 or 2), `exact` (boolean query matching mode), `a` and `b` (arrays of 1–10,000 slots each). Both arrays must contain at least one request row.

| Format | Slots | Reader support |
| --- | --- | --- |
| v1 | Every slot is a request row | 0.1.0, 0.2.0-rc.1 and 0.2.0 |
| v2 | Each skipped entry becomes `null`. At least one such gap must exist across the two arrays | 0.2.0-rc.1 and 0.2.0 |

For example, the following report preserves a skipped entry at A #1. The GET still has reference A #2.

```json
{"version":2,"exact":false,"a":[null,{"route":1,"host":1,"method":"GET","status":200,"ms":150,"wait":90}],"b":[{"route":1,"host":1,"method":"GET","status":503,"ms":400,"wait":null}]}
```

A request row has exactly these fields in order.

| Key | Allowed report value | How Harpair derives it |
| --- | --- | --- |
| `route` | Positive integer | Group ID shared by both captures |
| `host` | Positive integer | Origin ID shared by both captures |
| `method` | `GET`, `HEAD`, `POST`, `PUT`, `DELETE`, `CONNECT`, `OPTIONS`, `TRACE`, `PATCH`, `OTHER` | Other tokens retain separate route identities but all display as `OTHER` |
| `status` | Integer 100–599 or 0 | Missing or invalid `response.status` becomes 0, displayed as `?` |
| `ms` | Integer 0–3,600,000 or `null` | HAR `time`, in milliseconds |
| `wait` | Integer 0–3,600,000 or `null` | HAR `timings.wait`, in milliseconds |

Timing fields are independent. Each finite number in range rounds to the nearest millisecond, with halves rounded up. Missing, negative, nonnumeric or over-limit samples become `null`. Zero remains a measurement.

Route IDs and origin IDs each start at 1 and increase by one on first encounter, so neither can exceed 20,000. Reusing a route requires the same host and method. IDs are local to the comparison. **R07 in another report may represent a different request.**

The reader validates every row and checks that re-encoding produces the same text. Use the field order above and either compact JavaScript `JSON.stringify` output or two-space indentation. LF and CRLF are accepted, with an optional single final newline. Duplicate keys, extra fields, reordered keys, alternative number spellings and extra whitespace fail the check. Keep the original export when a ticketing system reformats JSON.

### Comparing with 0.1.0

The JSON version describes the data layout. Harpair recomputes signals on import. For example, a v1 route with A `[200]` and B `[503, 200]` opens in both releases. Version 0.1.0 pairs the first entries and reports a new error. Version 0.2.0, like 0.2.0-rc.1, pairs the two successes and records the 503 as an unmatched HTTP error. The underlying observations are identical. Use the same Harpair release when comparing findings and include the app version in a ticket.

## Interpreting signals

Each reader computes signals from the rows. The headline identifies the earliest **New error** by B entry number. The headline says **Possible new error** when that pair is estimated. If none qualifies, other HTTP errors can still be present.

| Signal | Trigger on one route |
| --- | --- |
| New error | At least one matched pair changes from 100–399 in A to 400–599 in B |
| HTTP error | B contains a 400–599 response and the route has no New error |
| Added / Missing | Only B / only A contains the route |
| Status | Paired statuses differ, including transitions involving 0, and the route has no New error |
| Count | Both sides contain the route with different numbers of requests |
| Slower | Median duration in B is at least 200 ms higher **and** at least 1.5 times the median in A |
| Unknown | At least one status is 0 on either side |

Medians use every known sample on that side of the route, including unpaired entries. An even sample count uses the mean of the middle two. No samples gives **—**. The duration delta is B minus A and needs both medians. A missing wait sample has no effect on the duration delta.

Default priority puts new errors first, followed by other B errors, slower routes, other flagged routes and unflagged routes. New errors follow B entry order. Remaining ties use descending duration delta (missing counts as zero for sorting), then ascending route ID.

Markdown includes every route and the first six occurrences per side per route. A marker such as `… +4` counts occurrences beyond that preview. The signal column includes the number of unmatched B errors and the first such entry even when it falls beyond the preview. Calculations and the headline still use the full arrays. JSON retains every row, including wait measurements. Browser filters and pagination do not limit exports.

## Sharing limits

Exports omit URLs, cookies, headers, payloads, timestamps, filenames and the local route lookup. **Reveal local path** displays an origin and pathname from the original capture. These may contain sensitive identifiers. Hide them before sharing a screen.

The report still reveals the sequence and grouping of operations, skipped positions, methods, status codes and timings. These can identify a service or activity. Review the entire export before sharing. A valid file proves only that the data fits this format. A sender can fabricate measurements, and no signature ties them to an original HAR. A repeated request alone cannot establish a retry, and a timing change alone cannot establish a cause.

See [the parser](../src/core.js), [signal rules](../src/analysis.js) and [security guidance](../SECURITY.md).
