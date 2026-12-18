import { analyze, alias, delta, duration, signalName } from './analysis.js';

function sequence(rows) {
  if (!rows.length) return '—';
  const items = rows.slice(0, 6).map(x => '#' + x.index + ' ' + (x.status || '?'));
  if (rows.length > items.length) items.push('… +' + (rows.length - items.length));
  return '`' + items.join(', ') + '`';
}

function observations(route, lang) {
  const es = lang === 'es';
  const items = route.flags.map(flag => signalName(flag, lang));
  if (route.mode === 'aligned') items.push(es ? 'Pares estimados' : 'Estimated pairs');
  if (route.mode === 'fallback') items.push(es ? 'Aproximación rápida' : 'Fast approximation');
  if (route.ambiguous) items.push(es ? 'Emparejamiento ambiguo' : 'Ambiguous pairing');
  // Keep the first unmatched error visible even when the sequence is truncated.
  if (route.unmatchedErrors) {
    const { b } = route.pairs.find(p => !p.a && p.b.status >= 400);
    const label = es ? 'Errores de B sin pareja' : 'Unmatched errors in B';
    items.push(`${label} · ${route.unmatchedErrors} (${es ? 'primero' : 'first'} \`#${b.index} ${b.status}\`)`);
  }
  return items.join(', ') || '—';
}

export function markdown(report, lang = 'en') {
  const { routes, headline, skipped } = analyze(report, lang);
  const a = report.a.length - skipped.a;
  const b = report.b.length - skipped.b;
  const es = lang === 'es';
  const lines = [
    es ? '# Harpair · comparación de red' : '# Harpair · network comparison', '',
    es ? '> Revisa el informe antes de compartirlo. Los patrones, estados y tiempos pueden identificar un servicio.'
      : '> Review before sharing. Request patterns, status codes and timings may identify a service.', '',
    es ? `Peticiones HTTP(S) · A (referencia) ${a} · B (incidencia) ${b} · ${routes.length} rutas`
      : `HTTP(S) requests · A (baseline) ${a} · B (incident) ${b} · ${routes.length} routes`, '',
  ];
  if (skipped.a || skipped.b) {
    const label = es ? 'Entradas no HTTP(S) omitidas' : 'Skipped non-HTTP(S) entries';
    lines.push(`${label} · A ${skipped.a} · B ${skipped.b}`, '');
  }
  lines.push(
    '`' + headline + '`', '',
    es ? '| Ruta | Origen | Método | A · # estado | B · # estado | Mediana A | Mediana B | Δ | Señales |'
      : '| Route | Origin | Method | A · # status | B · # status | Median A | Median B | Δ | Signals |',
    '|---|---|---|---|---|---:|---:|---:|---|',
  );
  for (const r of routes) {
    lines.push('| ' + [alias(r.id), alias(r.host, 'H'), r.method, sequence(r.a), sequence(r.b),
      duration(r.before), duration(r.after), delta(r.change), observations(r, lang)].join(' | ') + ' |');
  }
  if (es) {
    lines.push('', 'Agrupación por método, origen y ruta' +
      (report.exact ? ', incluida la consulta.' : ', sin tener en cuenta la consulta.') +
      ' # indica la posición original en el HAR y ? un estado desconocido.' +
      ' Cada celda muestra hasta seis entradas. Las medianas usan todas las duraciones conocidas.' +
      ' Una ruta más lenta tarda al menos 200 ms más y al menos 1,5 veces lo que tardaba en A.',
      '', 'Las peticiones se emparejan por orden. Si las cantidades difieren, se estima la correspondencia usando los estados.' +
      ' La comparación no demuestra la causa ni confirma que una repetición sea un reintento.', '');
  } else {
    lines.push('', 'Matched by method, origin and path' +
      (report.exact ? ' including query strings.' : ' ignoring query strings.') +
      ' # is the one-based HAR entry, ? is unknown status.' +
      ' Up to six entries per cell. Medians use all known durations.' +
      ' Slower means at least +200 ms and at least 1.5× baseline.',
      '', 'Requests pair in order. When counts differ, status codes help estimate the pairing.' +
      ' These signals do not establish cause. Repetition alone does not prove a retry.', '');
  }
  return lines.join('\n');
}
