# Harpair security and privacy

Security fixes target the latest version on the default branch. Please include the affected version in your report.

## Reporting safely

**Keep security and privacy reports private.** On [GitHub Security](https://github.com/AlvaroValles/harpair/security), choose **Report a vulnerability** if available. If the button is missing, use an existing private channel with the maintainer. Otherwise use the [suggestion form](https://github.com/AlvaroValles/harpair/issues/new?template=feature.yml) to request a private contact method. Write only “Private contact requested” in the title and required fields. That request is public. Wait for a private channel before sharing any details.

**En español.** Para comunicar un fallo de seguridad o privacidad usa **Security → Report a vulnerability**. Si falta la opción y no tienes un contacto privado del responsable, usa el [formulario de sugerencias](https://github.com/AlvaroValles/harpair/issues/new?template=feature.yml) y escribe únicamente «Solicito un canal privado» en el título y los campos obligatorios. Esa solicitud será pública. Espera a disponer de él para explicar el fallo. Indica la versión, el entorno y los pasos con datos inventados. Nunca publiques capturas reales ni detalles de la vulnerabilidad.

Do not post real HARs, reports, URLs, credentials or sensitive screenshots in issues or pull requests. Describe the affected version, platform, expected behavior and a reproduction with newly invented data. If a capture has already leaked, restrict access, notify the data owner and follow their incident process, including revoking affected credentials. Deleting a message may leave copies.

## Boundaries

| Data | Intended behavior |
| --- | --- |
| Source HAR | Untrusted, potentially confidential. Parsed as JSON locally. No execution of captured scripts, no replay, no application networking or telemetry. |
| In memory | During comparison, parsed origins, paths and queries can exist in memory. The local lookups store origin and path. Revealing a path can expose identifiers and tokens. Harpair conceals it when opening help or export, switching routes or hiding the tab. Hide it yourself before sharing a screen. |
| JSON | Fresh records of bounded numbers, nulls, a mode bit, a format version and an enumerated method. In v2 a null row reveals a skipped position, with no URL or scheme. Unknown fields, inconsistent IDs, duplicate keys and noncanonical JSON fail import. No arbitrary source strings. |
| Markdown | Generated from the validated report. Each row is a route. The first six entries per side are shown. Filters do not redact exports. |
| Other copies | User downloads, shell redirection, clipboard and browser history remain under the user's control. The app does not promise secure erasure. |

**Pseudonymous metadata remains sensitive.** Equality across routes, response codes, entry order and precise timings can reveal behavior or identify an organization. Deliberately crafted measurements could encode data. Validation checks structure, not truth, provenance, anonymity or consent. Review every export under your organization's policy before disclosing it, including to an AI tool.

The standalone document embeds a hash-restricted Content Security Policy and uses text nodes for output. No storage APIs or remote assets are needed. This cannot protect against a modified HTML file, hostile extension, compromised browser, clipboard sync or other software on the device. Obtain the app from a trusted source. Checksums only help if the reference digest is trusted. The CLI never needs elevated privileges. Use a private, trusted directory and avoid shell redirects to existing files or symlinks.

## Static hosting

The downloaded HTML and the prepared Pages document are byte-identical. GitHub Pages receives the initial page request and [logs the visitor’s IP address](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). The app then reads file bytes with browser APIs. It does not submit forms, use a backend, register a service worker or send the files to an analytics service. The CSP blocks outbound connections. Automatic translation and spellchecking are discouraged on the document. These controls cannot guarantee the behavior of extensions, a modified web host or other software on the device. If trust in the host is a concern, inspect the source, verify the release digest from an independent trusted copy and disconnect before loading captures.

The Pages build accepts only an isolated index.html. The deployment workflow requires a manual run on the default branch of a public repository and uses separate build and deployment jobs. Do not select the repository root or the release directory as a hosting source.

## Resource limits and review evidence

Each input is capped at 20 MiB and 10,000 entries. The app still allocates the decoded document, parsed graph, normalized values and output. A small input can require much more memory than its file size. Use a suitable isolated environment for untrusted files. Untrusted JavaScript callers with access to internal objects are outside the threat model.

Tests exercise planted markers in URLs, headers, body fields, methods and filesystem errors, canonical report validation, unsupported input, export parity and offline browser behavior. See [verification](docs/verification.md). A separate AI reviewer inspected the release candidate and exercised synthetic privacy and selection cases. There has been no external security certification or human penetration test.
