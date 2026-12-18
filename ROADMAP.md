# Roadmap

## Harpair 0.2.0

- Keep original entry numbers in mixed browser captures, distinguish extra errors and flag uncertain matches.
- Compare query grouping on the device before sharing a report. Use the same comparison engine in the bilingual browser app and CLI.
- Distribute a self-contained HTML file, CLI archive and checksums. See [verification](docs/verification.md) for environments tested and remaining gaps.

## First user tests

- Give one volunteer the synthetic HARs and another only the portable JSON. Check if they can identify the same failing occurrence without sharing a URL.
- Ask whether the distinction between an extra call and a proven retry is clear. Test different browser exporters using invented cases.
- Request only synthetic reproductions. Each new export field needs a privacy review, versioning decision and negative test.
- Check file opening, keyboard navigation and a full export and import with a screen reader. Prioritize Firefox, Safari and phones where manual coverage is missing.

## Explore if evidence supports it

- Grouping by selected query keys for APIs with volatile nonces.
- Coarser timing buckets for higher sensitivity workflows.
- A worker for larger inputs after profiling memory and responsiveness.

Harpair will keep a local, account-free workflow. Server-side uploads, automated replay and model calls are outside the current scope.
