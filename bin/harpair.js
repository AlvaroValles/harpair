#!/usr/bin/env node
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { compare, InputError, MAX_BYTES, parseHar, parseReport } from '../src/core.js';
import { markdown } from '../src/report.js';
import { errorMessage } from '../src/messages.js';

const limit = MAX_BYTES / 1024 / 1024;
const help = {
  es: `Harpair • Compara dos capturas de red sin conexión.

  harpair compare <referencia.har> <incidencia.har> [--exact] [--json]
  harpair read <informe.json> [--json]
  harpair demo [--json]
  harpair --help | --version

  --lang es|en  Idioma de la ayuda, mensajes e informe Markdown. Por defecto, inglés.
  --exact       Incluye las consultas al agrupar rutas. Sus valores quedan en el equipo.
  --json        Genera un informe JSON portátil independiente del idioma.

Usa archivos normales en UTF-8 de hasta ${limit} MiB. Pon -- antes de rutas que empiecen por un guion.
Revisa cada informe antes de compartirlo. Los patrones y los tiempos pueden identificar un servicio.
No redirijas la salida a un archivo de entrada. La terminal podría vaciarlo antes de empezar.`,
  en: `Harpair • Compare two network captures offline.

  harpair compare <baseline.har> <incident.har> [--exact] [--json]
  harpair read <report.json> [--json]
  harpair demo [--json]
  harpair --help | --version

  --lang es|en  Language of help, messages and Markdown. Defaults to English.
  --exact       Include query strings in route matching. Values stay local.
  --json        Write a portable, language-independent JSON report to stdout.

Use regular UTF-8 files up to ${limit} MiB. Put -- before paths starting with a dash.
Review reports before sharing. Request patterns and timings can identify a service.
Never redirect output to an input file. Your shell can truncate it before launch.`,
};

class UsageError extends Error {}
class FileError extends Error {}

// Keep usage errors localized even when parseArgs rejects an unknown flag.
// Stop at -- so a literal filename cannot select the language.
let lang = 'en';
for (const [i, arg] of process.argv.entries()) {
  if (arg === '--') break;
  if (arg === '--lang=es' || (arg === '--lang' && process.argv[i + 1] === 'es')) lang = 'es';
}

function options() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        lang: { type: 'string', default: 'en' },
        exact: { type: 'boolean' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean' },
      },
    });
  } catch {
    // Node's default parse error includes the original argument.
    throw new UsageError();
  }
}

function readFile(path) {
  if (!lstatSync(path).isFile()) throw new InputError('Expected a regular file.');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new InputError('Expected a regular file.');
    if (stat.size > MAX_BYTES) throw new InputError('File exceeds the size limit.');

    // A file can grow after stat. Probe one extra byte and cap allocation.
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const count = readSync(fd, buffer, offset, buffer.length - offset);
      if (!count) break;
      offset += count;
    }
    if (offset !== stat.size) throw new InputError('File changed while reading. Try again.');
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer.subarray(0, offset));
    } catch {
      throw new InputError('Expected UTF-8 text.');
    }
  } finally {
    closeSync(fd);
  }
}

function load(path, label, parse) {
  try {
    return parse(readFile(path));
  } catch (error) {
    // File system errors can contain private paths. Only show controlled messages.
    throw new FileError(label + ' · ' + errorMessage(error, lang));
  }
}

function main() {
  const { values, positionals: [command, ...files] } = options();
  if (!['en', 'es'].includes(values.lang)) throw new UsageError();
  lang = values.lang;
  const es = lang === 'es';
  if (values.help || (command === 'help' && !files.length)) return help[lang];
  if (values.version && !command) {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  }
  if (values.version || (values.exact && command !== 'compare')) throw new UsageError();

  let report;
  if (command === 'read' && files.length === 1) {
    report = load(files[0], es ? 'Informe' : 'Report', parseReport);
  } else if ((command === 'compare' && files.length === 2) ||
             (command === 'demo' && files.length === 0)) {
    const [before, after] = command === 'demo'
      ? ['baseline', 'incident'].map(name => new URL(`../examples/${name}.har`, import.meta.url))
      : files;
    const a = load(before, es ? 'Referencia' : 'Baseline', parseHar);
    const b = load(after, es ? 'Incidencia' : 'Incident', parseHar);
    report = compare(a, b, { exact: values.exact }).report;
  } else {
    throw new UsageError();
  }
  return values.json ? JSON.stringify(report, null, 2) : markdown(report, lang).trimEnd();
}

process.stdout.on('error', () => {
  process.stderr.write(lang === 'es' ? 'harpair · No se pudo escribir la salida.\n' : 'harpair · Could not write output.\n');
  process.exitCode = 1;
});

try {
  process.stdout.write(main() + '\n');
} catch (error) {
  const usage = error instanceof UsageError;
  const message = error instanceof FileError ? error.message
    : lang === 'es' ? 'No se pudo generar el informe.' : 'Unable to produce report.';
  process.stderr.write(usage ? help[lang] + '\n' : `harpair · ${message}\n`);
  process.exitCode = usage ? 2 : 1;
}
