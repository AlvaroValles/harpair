# Changelog

## 0.2.0 · First public release

- Switch the browser interface and Markdown between English and Spanish. The CLI accepts `--lang es` and `--lang en`.
- Import mixed captures with numbered gaps for supported non-HTTP entries. Read v1 and v2 JSON. Only reports containing gaps require v2.
- Preserve repeated requests, estimate pairs by order and status when counts differ and flag tied matches, bounded approximations and unmatched errors. Older readers can interpret the same v1 report differently.
- Compare query grouping in place and keep the selected side and file position anchored. The alternate grouping and parameter values stay local.
- Fix stale file selection after invalid drops, private paths behind dialogs, pagination focus and selected occurrence highlighting.
- Build a separate Pages directory and verified release artifacts. Add browser privacy checks and cross-platform CI.

## 0.1.0 · Development preview

- Compare baseline and incident HTTP archives in a standalone HTML file or Node CLI.
- Pair occurrences across captures, inspect status changes and compare duration and wait medians.
- Review Markdown or export a closed-format v1 JSON report that reopens without the HARs.
- Include a synthetic checkout, tests, offline packaging checks and English and Spanish guides.
- Prevent exporting stale results after a failed report import. Open long repeated sequences at the first new error pair.
