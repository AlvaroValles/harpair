# Harpair · network comparison

> Review before sharing. Request patterns, status codes and timings may identify a service.

HTTP(S) requests · A (baseline) 9 · B (incident) 10 · 10 routes

`Possible new error: R07 POST · A #7 (200) → B #7 (503).`

| Route | Origin | Method | A · # status | B · # status | Median A | Median B | Δ | Signals |
|---|---|---|---|---|---:|---:|---:|---|
| R07 | H03 | POST | `#7 200` | `#7 503, #8 503` | 180 ms | 1200 ms | +1020 ms | New error, Count, Slower, Estimated pairs, Ambiguous pairing, Unmatched errors in B · 1 (first `#8 503`) |
| R04 | H03 | GET | `#4 200` | `#4 200` | 210 ms | 650 ms | +440 ms | Slower |
| R08 | H03 | GET | `#8 200` | — | 287 ms | — | — | Missing |
| R10 | H03 | GET | — | `#9 200` | — | 240 ms | — | Added |
| R05 | H03 | POST | `#5 200` | `#5 200` | 310 ms | 332 ms | +22 ms | — |
| R01 | H01 | GET | `#1 200` | `#1 200` | 146 ms | 161 ms | +15 ms | — |
| R02 | H02 | GET | `#2 200` | `#2 200` | 58 ms | 58 ms | 0 ms | — |
| R06 | H03 | GET | `#6 200` | `#6 200` | 92 ms | 92 ms | 0 ms | — |
| R09 | H01 | POST | `#9 204` | `#10 204` | 76 ms | 76 ms | 0 ms | — |
| R03 | H02 | GET | `#3 200` | `#3 200` | 127 ms | 104 ms | -23 ms | — |

Matched by method, origin and path ignoring query strings. # is the one-based HAR entry, ? is unknown status. Up to six entries per cell. Medians use all known durations. Slower means at least +200 ms and at least 1.5× baseline.

Requests pair in order. When counts differ, status codes help estimate the pairing. These signals do not establish cause. Repetition alone does not prove a retry.
