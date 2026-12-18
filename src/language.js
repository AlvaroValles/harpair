// Static copy lives beside its English counterpart in index.html. All
// substitutions are plain text. File data never enters this dictionary.
const strings = {
  title: ['Harpair · Offline network comparison', 'Harpair · Comparación local de red'],
  open: ['Open report', 'Abrir informe'], close: ['Close', 'Cerrar'],
  guide: ['How it works', 'Ayuda'], search: ['Find route by ID', 'Buscar ruta por ID'],
  find: ['Find ID', 'Buscar ID'], filter: ['Filter routes', 'Filtrar rutas'],
  sort: ['Sort routes', 'Ordenar rutas'], detail: ['Route detail', 'Detalle de ruta'],
  preview: ['Report preview', 'Vista previa del informe'],
  a: ['Baseline', 'Referencia'], b: ['Incident', 'Incidencia'], report: ['Report', 'Informe'],
  drop: ['Drop one HAR per slot.', 'Suelta un solo HAR en cada zona.'],
  read: ['Reading…', 'Leyendo…'], requests: ['HTTP(S) requests', 'peticiones HTTP(S)'],
  chooseA: ['Choose baseline HAR', 'Elige el HAR de referencia'],
  chooseB: ['Choose incident HAR', 'Elige el HAR de la incidencia'],
  change: ['Click to replace', 'Pulsa para sustituir'], here: ['or drop a file here', 'o suelta el archivo aquí'],
  demo: ['Demo', 'Demo'], imported: ['Imported', 'Importado'], local: ['Local', 'Local'],
  skipped: ['Skipped non-HTTP(S) entries', 'Entradas no HTTP(S) omitidas'],
  match: ['Method, origin and path', 'Método, origen y ruta'],
  exact: ['Query strings matched', 'Se distinguen las consultas'],
  loose: ['Query strings ignored', 'Se ignoran las consultas'],
  variants: ['Routes with different queries', 'Rutas con consultas distintas'],
  renumber: ['Changing mode can change route IDs.', 'Los ID pueden cambiar al cambiar el modo.'],
  changed: ['Grouping updated', 'Agrupación actualizada'],
  fixed: ['Matching was fixed at export.', 'El criterio se fijó al exportar.'],
  variantsFound: ['Multiple queries', 'Varias consultas'],
  seq: ['File position', 'Posición original'],
  prevSteps: ['Previous requests', 'Peticiones anteriores'], nextSteps: ['Next requests', 'Peticiones siguientes'],
  prevPages: ['Previous routes', 'Rutas anteriores'], nextPages: ['Next routes', 'Rutas siguientes'],
  prevPairs: ['Previous occurrences', 'Pares anteriores'], nextPairs: ['Next occurrences', 'Pares siguientes'],
  of: ['of', 'de'], route: ['Route', 'Ruta'],
  empty: ['No routes match. Clear search or change the filter.', 'No hay resultados. Borra la búsqueda o cambia el filtro.'],
  select: ['Select a request above to see details.', 'Selecciona una petición arriba para ver detalles.'],
  origin: ['Origin', 'Origen'], count: ['Requests', 'Peticiones'],
  time: ['Median time', 'Mediana total'], wait: ['Median wait', 'Mediana de espera'],
  evidence: ['Request pairs', 'Pares de peticiones'], off: ['No match', 'Sin pareja'],
  unmatched: ['Unmatched errors in B', 'Errores sin pareja en B'],
  aligned: ['Estimated by status and order.', 'Estimación por estado y orden.'],
  ambiguous: ['Several pairings fit equally well. Showing the earliest.', 'Hay varias opciones equivalentes. Se muestra la primera.'],
  fallback: ['Large sequence. Approximate pairing from the ends.', 'Secuencia larga. Estimación a partir de los extremos.'],
  reveal: ['Reveal local path', 'Mostrar ruta local'], conceal: ['Hide local path', 'Ocultar ruta local'],
  absent: ['Local paths are absent from this report.', 'Este informe no incluye rutas locales.'],
  copied: ['Copied', 'Copiado'], manual: ['Selected · use Ctrl/Cmd+C', 'Seleccionado · usa Ctrl/Cmd+C'],
};

export function translator(lang) {
  return key => strings[key][lang === 'es' ? 1 : 0];
}

export function localize(lang) {
  const translate = translator(lang);
  document.documentElement.lang = lang;
  document.title = translate('title');
  for (const node of document.querySelectorAll('[data-es]')) {
    node.dataset.en ??= node.textContent;
    node.textContent = node.dataset[lang];
  }
  for (const id of ['guide', 'search', 'filter', 'sort', 'detail']) {
    document.getElementById(id).setAttribute('aria-label', translate(id));
  }
  document.getElementById('search').placeholder = translate('find');
  document.querySelector('textarea').setAttribute('aria-label', translate('preview'));
  document.getElementById('open-report').setAttribute('aria-label', translate('open'));
  for (const btn of document.querySelectorAll('.close')) btn.setAttribute('aria-label', translate('close'));
  for (const svg of document.querySelectorAll('svg')) svg.setAttribute('aria-hidden', 'true');
}
