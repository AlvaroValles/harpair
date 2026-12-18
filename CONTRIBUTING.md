# Contributing to Harpair

Unless you explicitly state otherwise or have a separate applicable agreement, contributions intentionally submitted for inclusion are offered under the [Apache License 2.0](LICENSE). Please flag any exceptions before submitting.

Harpair compares a baseline HTTP archive with an incident archive on the user's machine. Help is especially welcome on puzzling comparisons, browser accessibility, compatibility and clear explanations in English or Spanish. Please read our [code of conduct](CODE_OF_CONDUCT.md).

## Start with a synthetic case

Use the [bug and feature forms](https://github.com/AlvaroValles/harpair/issues/new/choose) in English or Spanish. For a bug, try the examples first. Reduce the case to the smallest pair of invented requests that demonstrates the difference. Include the version, platform, matching mode, expected result and actual result. For a feature, describe a specific diagnosis that is hard to make today and how someone could verify an improvement.

**Keep real data out of GitHub.** Use invented data from the start, even in screenshots, test output and commit history. HARs can contain credentials. Even reports without free text can reveal private request patterns and timings. Follow [SECURITY.md](SECURITY.md) for suspected leaks or other vulnerabilities.

## Run locally

From the repository root with Node.js 22 or newer and npm, run the following.

```sh
npm ci --ignore-scripts --offline --no-audit --no-fund
npm run pages
npm test
npm run demo
```

Open the generated `Harpair.html` directly in a browser. Try the same pair in the CLI with `node bin/harpair.js compare examples/baseline.har examples/incident.har`. When touching the interface, check keyboard navigation and narrow screens in both languages. Run the [browser and accessibility checks](docs/verification.md) with synthetic data. Keep product dependencies separate from optional test tools.

## Prepare a change

1. Keep the patch focused. Discuss format changes or new dependencies before implementing them.
2. Add a regression test under `test/`. For a privacy change, plant a unique invented marker in the input and check that it never appears in shared output or error messages.
3. Preserve offline operation and the [report format](docs/format.md). Validate imported reports as untrusted input. Keep captured strings out of exports.
4. Edit source, then rebuild and include any resulting change to the tracked `Harpair.html`. Run the tests and inspect the staged diff for unrelated files and sensitive data.
5. Explain the behavior change, tests run and remaining gaps in the pull request. Only submit material you have the right to contribute.
