import { InputError, MAX_BYTES, parseHar, parseReport } from './core.js';
import { alias, analyze, compareViews, delta, duration, median, signalName } from './analysis.js';
import { errorMessage } from './messages.js';
import { markdown } from './report.js';
import { translator, localize } from './language.js';

// The standalone build injects only the two synthetic HARs in demoFiles.
const $ = id => document.getElementById(id);
const input = {};
const pending = new Set();
const pageSize = 10;
const narrow = matchMedia('(max-width: 700px)');
const stacked = matchMedia('(max-width: 820px)');
let current, summary, visible, selected, views, source, failure;
let page = 0, step = 0, occurrence = 0;
let anchorSide;
let lang = navigator.language.toLowerCase().split('-')[0] === 'es' ? 'es' : 'en';
let t = translator(lang);

function element(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function action(cls, text, callback) {
  const button = element('button', cls, text);
  button.onclick = callback;
  return button;
}

function fail(id, error) {
  // Retain only controlled input errors if the user switches languages.
  failure = id ? { id, error: error instanceof InputError ? error : null } : null;
  const message = id === 'drop' ? t('drop') : id ? t(id) + ' · ' + errorMessage(error, lang) : '';
  $('error').textContent = message;
  $('error').hidden = !message;
  if (message) $('error').scrollIntoView({ block: 'nearest' });
}

function updateReady() {
  $('compare').disabled = !!pending.size || !input.a || !input.b;
  for (const id of ['demo', 'open-report', 'new']) $(id).disabled = !!pending.size;
  for (const id of ['a', 'b']) {
    $(id).disabled = pending.has(id) || pending.has('report');
    dropState(id);
  }
}

async function load(id, file) {
  if (pending.has(id) || pending.has('report')) return;
  if (id === 'report') reset();
  else delete input[id];
  if (!file) {
    updateReady();
    return fail('drop');
  }
  pending.add(id);
  updateReady();
  fail();
  try {
    if (file.size > MAX_BYTES) throw new InputError('File exceeds the 20 MiB limit.');
    const bytes = await file.arrayBuffer();
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      throw new InputError('Expected UTF-8 text.');
    }
    if (id === 'report') show({ report: parseReport(text) }, 'imported');
    else {
      input[id] = parseHar(text);
      $('announce').textContent = t(id) + ' · ' + input[id].count + ' ' + t('requests');
    }
  } catch (error) {
    fail(id, error);
  } finally {
    pending.delete(id);
    updateReady();
  }
}

function dropState(id) {
  const data = input[id], box = $(id);
  box.classList.toggle('ready', !!data);
  box.querySelector('use').setAttribute('href', data ? '#check' : '#upload');
  const label = data ? data.count + ' ' + t('requests') : t(id === 'a' ? 'chooseA' : 'chooseB');
  box.querySelector('b').textContent = pending.has(id) ? t('read') : label;
  box.querySelector('span').textContent = data ? t('change') : t('here');
  box.setAttribute('aria-label', t(id) + ' · ' + box.querySelector('b').textContent +
    ' · ' + box.querySelector('span').textContent);
}

for (const id of ['a', 'b', 'report']) {
  const picker = $(id + '-file');
  const box = $(id === 'report' ? 'open-report' : id);
  box.onclick = () => picker.click();
  picker.onchange = () => {
    if (picker.files.length) load(id, picker.files[0]);
    picker.value = '';
  };
  if (id === 'report') continue;
  box.ondragover = () => { if (!box.disabled) box.classList.add('over'); };
  box.ondragleave = () => box.classList.remove('over');
  box.ondrop = event => {
    box.classList.remove('over');
    if (!box.disabled) load(id, event.dataTransfer.files.length === 1 ? event.dataTransfer.files[0] : null);
  };
}
document.ondragover = document.ondrop = event => event.preventDefault();

function clearInputs() {
  for (const id of ['a', 'b']) delete input[id];
  $('exact').checked = false;
  updateReady();
}

function resetFilters() {
  $('filter').value = 'all';
  $('sort').value = 'priority';
  $('search').value = '';
}

function reset() {
  clearInputs();
  current = summary = visible = selected = views = source = undefined;
  for (const id of ['detail', 'list', 'lanes', 'pages', 'steps', 'finding', 'announce',
    'skipped', 'variance', 'total', 'mode', 'source', 'feedback']) $(id).replaceChildren();
  resetFilters();
  $('rematch').checked = false;
  anchorSide = undefined;
  preview.value = '';
  $('results').hidden = true;
  $('start').hidden = false;
  fail();
  $('a').focus();
  window.scrollTo(0, 0);
}

function show(result, kind) {
  fail();
  clearInputs();
  current = result;
  source = kind;
  $('start').hidden = true;
  $('results').hidden = false;
  resetFilters();
  applyView();
  document.querySelector('#results h1').focus();
  window.scrollTo(0, 0);
}

function displaySummary() {
  $('source').textContent = t(source);
  $('rematch').checked = current.report.exact;
  $('rematch').disabled = !views;
  $('variance').textContent = views
    ? t('variants') + ' · ' + views.splitCount + ' · ' + t('renumber')
    : t('fixed');
  const variants = $('filter').querySelector('[value="variants"]');
  variants.hidden = variants.disabled = !views;
  $('mode').textContent = t('match') + ' · ' + t(current.report.exact ? 'exact' : 'loose');
  $('finding').textContent = summary.headline;
  $('finding').className = summary.routes[0].newError >= 0 ? 'alert' : '';
  const { a, b } = summary.skipped;
  $('skipped').hidden = !a && !b;
  $('skipped').textContent = t('skipped') + ' · A ' + a + ' · B ' + b;
}

function applyView(anchor) {
  summary = analyze(current.report, lang);
  displaySummary();
  selected = undefined;
  if (anchor) {
    const id = current.report[anchor.side][anchor.index - 1].route;
    selected = summary.routes.find(r => r.id === id);
  }
  filterRoutes(anchor);
}

function fromHar(a, b, exact, kind) {
  views = compareViews(a, b);
  show(exact ? views.exact : views.loose, kind);
}

$('compare').onclick = () => fromHar(input.a, input.b, $('exact').checked, 'local');
$('demo').onclick = () => fromHar(...demoFiles.map(parseHar), false, 'demo');
$('new').onclick = reset;

$('rematch').onchange = () => {
  const pair = selected?.pairs[occurrence];
  const side = anchorSide ?? (pair?.b ? 'b' : 'a');
  const anchor = pair && { side, index: pair[side].index };
  current = $('rematch').checked ? views.exact : views.loose;
  resetFilters();
  applyView(anchor);
  $('announce').textContent = t('changed') + ' · ' + alias(selected.id) + ' · ' + t('renumber');
};

function pager(box, key, index, total, size, jump) {
  box.replaceChildren();
  box.hidden = total <= size;
  if (box.hidden) return;
  function move(direction) {
    jump(index + direction);
    const buttons = box.querySelectorAll('button');
    const preferred = buttons[direction > 0 ? 1 : 0];
    (preferred.disabled ? box.querySelector(':enabled') : preferred).focus();
  }
  const prev = action('quiet', '‹', () => move(-1));
  const next = action('quiet', '›', () => move(1));
  prev.setAttribute('aria-label', t('prev' + key));
  next.setAttribute('aria-label', t('next' + key));
  prev.disabled = !index;
  next.disabled = (index + 1) * size >= total;
  const range = (index * size + 1) + '–' + Math.min((index + 1) * size, total) + ' ' + t('of') + ' ' + total;
  box.append(prev, element('span', '', range), next);
}

function columns() {
  return narrow.matches ? 5 : 12;
}

function position() {
  const pair = selected?.pairs[occurrence];
  return pair?.[anchorSide]?.index ?? pair?.b?.index ?? pair?.a?.index;
}

narrow.onchange = event => {
  if (!current) return;
  const index = position();
  const previousSize = event.matches ? 12 : 5;
  const wasVisible = index && Math.floor((index - 1) / previousSize) === step;
  step = Math.floor((wasVisible ? index - 1 : step * previousSize) / columns());
  lanes();
};

function statusClass(status) {
  return !status ? 'unknown' : status >= 400 ? 'bad' : 'good';
}

function lanes() {
  const { a, b } = current.report;
  const size = columns();
  const total = Math.max(a.length, b.length);
  pager($('steps'), 'Steps', step, total, size, n => { step = n; lanes(); });
  const ruler = element('div', 'lane ruler');
  ruler.setAttribute('aria-hidden', 'true');
  ruler.append(element('span', '', t('seq')));
  for (let i = step * size; i < Math.min(total, (step + 1) * size); i++) {
    ruler.append(element('span', '', i + 1));
  }
  $('lanes').replaceChildren(ruler);
  for (const side of ['a', 'b']) {
    const rows = current.report[side];
    const lane = element('div', side === 'a' ? 'lane' : 'lane incident');
    const name = element('b');
    name.append(element('span', 'letter', side.toUpperCase()), t(side),
      element('small', '', rows.length - summary.skipped[side]));
    lane.append(name);
    rows.slice(step * size, (step + 1) * size).forEach((row, i) => {
      const index = step * size + i + 1;
      const key = side + index;
      if (!row) {
        const gap = element('span', 'gap', '—');
        gap.title = t('skipped');
        lane.append(gap);
        return;
      }
      const tile = action('tile ' + statusClass(row.status), row.status || '?', () => {
        selected = summary.routes.find(r => r.id === row.route);
        resetFilters();
        filterRoutes({ side, index });
        if (stacked.matches) $('detail').focus();
        else $(key).focus({ preventScroll: true });
      });
      tile.id = key;
      tile.setAttribute('aria-pressed', row.route === selected?.id);
      if (selected?.pairs[occurrence][side]?.index === index) tile.setAttribute('aria-current', 'true');
      tile.title = t(side) + ' #' + index + ' · ' + alias(row.route) + ' · ' + duration(row.ms);
      tile.setAttribute('aria-label', (row.status || '?') + ' · ' + tile.title);
      lane.append(tile);
    });
    $('lanes').append(lane);
  }
}

function selectRoute(route, anchor) {
  selected = route;
  anchorSide = anchor?.side;
  occurrence = 0;
  if (!route) return;
  if (anchor) {
    occurrence = route.pairs.findIndex(pair => pair[anchor.side]?.index === anchor.index);
  } else if (route.newError >= 0) occurrence = route.newError;
  else if (route.errors) occurrence = route.pairs.findIndex(pair => pair.b?.status >= 400);
  step = Math.floor(((anchor?.index ?? position()) - 1) / columns());
}

function filterRoutes(anchor) {
  const rules = {
    all: () => true,
    error: r => r.errors,
    flag: r => r.flags.length,
    slow: r => r.flags.includes('Slower'),
    variants: r => current.affected?.has(r.id),
    repeat: r => r.a.length > 1 || r.b.length > 1,
    diff: r => !r.a.length || !r.b.length,
  };
  visible = summary.routes.filter(rules[$('filter').value]);
  const query = $('search').value.trim().toUpperCase().replace(/^R/, '');
  if (query) visible = visible.filter(r => String(r.id) === query || alias(r.id).slice(1) === query);
  if ($('sort').value === 'id') visible.sort((x, y) => x.id - y.id);
  if ($('sort').value === 'delta') {
    visible.sort((x, y) => (y.change ?? -Infinity) - (x.change ?? -Infinity));
  }
  selectRoute(visible.includes(selected) ? selected : visible[0], anchor);
  page = Math.max(0, Math.floor(visible.indexOf(selected) / pageSize));
  render();
}

$('search').oninput = $('filter').onchange = $('sort').onchange = () => {
  selected = undefined;
  filterRoutes();
  $('announce').textContent = selected ? t('route') + ' ' + alias(selected.id) : t('empty');
};

function tone(flag) {
  if (flag?.includes('error')) return 'rose';
  if (flag === 'Slower') return 'gold';
  if (flag === 'Added') return 'teal';
  return flag ? 'lilac' : '';
}

function render() {
  lanes();
  $('total').textContent = visible.length;
  const list = $('list');
  list.replaceChildren();
  if (!visible.length) list.append(element('p', 'empty', t('empty')));
  pager($('pages'), 'Pages', page, visible.length, pageSize, n => {
    page = n;
    selectRoute(visible[n * pageSize]);
    render();
  });
  const max = summary.routes.reduce((v, r) => Math.max(v, r.before, r.after), 1);
  for (const r of visible.slice(page * pageSize, (page + 1) * pageSize)) {
    const button = action('grid route', '', () => {
      selectRoute(r);
      render();
      if (stacked.matches) $('detail').focus();
      else $('list').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    });
    button.setAttribute('aria-pressed', r === selected);
    const identity = element('span', 'identity', alias(r.id));
    identity.append(element('small', '', r.method));
    const signal = element('span', 'pill ' + tone(r.flags[0]),
      r.flags.length ? signalName(r.flags[0], lang) : '—');
    const bars = element('span', 'bars');
    bars.title = 'A ' + duration(r.before) + ' / B ' + duration(r.after);
    bars.append(element('span', 'sr', bars.title));
    for (const ms of [r.before, r.after]) {
      const bar = element('i');
      bar.style.width = 100 * ms / max + '%';
      bars.append(bar);
    }
    button.append(identity, signal, bars, element('span', 'delta', delta(r.change)));
    list.append(button);
  }
  inspect();
}

function inspect() {
  const box = $('detail');
  box.replaceChildren();
  if (!selected) return box.append(element('p', 'empty', t('select')));
  const r = selected;
  const title = element('div', 'row');
  title.append(element('h2', '', alias(r.id)), element('b', 'method', r.method),
    element('small', 'host', t('origin') + ' ' + alias(r.host, 'H')));
  box.append(title);
  const tags = element('div', 'row tags');
  for (const flag of r.flags) tags.append(element('span', 'pill ' + tone(flag), signalName(flag, lang)));
  if (current.affected?.has(r.id)) tags.append(element('span', 'pill gold', t('variantsFound')));
  box.append(tags);
  const table = element('table', 'metrics');
  const cells = (name, a, b) => {
    const tr = table.insertRow();
    tr.append(element('th', '', name), element(name ? 'td' : 'th', '', a), element(name ? 'td' : 'th', '', b));
  };
  cells('', 'A', 'B');
  cells(t('count'), r.a.length, r.b.length);
  cells(t('time'), duration(r.before), duration(r.after));
  cells(t('wait'), ...[r.a, r.b].map(rows => duration(median(rows.map(x => x.wait)))));
  box.append(table, element('h3', '', t('evidence')));
  if (r.mode !== 'ordinal') {
    const note = t(r.mode) + (r.ambiguous && r.mode === 'aligned' ? ' ' + t('ambiguous') : '');
    box.append(element('p', 'small estimate', note));
  }
  if (r.unmatchedErrors) box.append(element('p', 'unmatched', t('unmatched') + ' · ' + r.unmatchedErrors));
  const evidence = element('div', 'evidence');
  const pagerBox = element('div', 'row pairs');
  function evidencePage(cursor) {
    evidence.replaceChildren();
    const start = cursor * 5;
    const end = Math.min(start + 5, r.pairs.length);
    for (let i = start; i < end; i++) {
      const pair = r.pairs[i];
      const line = element('div', 'pair-line' + (i === occurrence ? ' chosen' : ''));
      if (i === occurrence) line.setAttribute('aria-current', 'true');
      line.append(element('span', 'ordinal', i + 1));
      for (const [label, row] of [['A', pair.a], ['B', pair.b]]) {
        const cell = element('div', 'pair-cell');
        cell.append(element('span', 'side', label + ' '));
        if (row) {
          cell.append(element('span', 'index', '#' + row.index),
            element('b', statusClass(row.status), row.status || '?'),
            element('small', '', duration(row.ms)));
        } else cell.append(element('span', 'empty-cell', t('off')));
        line.append(cell);
      }
      evidence.append(line);
    }
    pager(pagerBox, 'Pairs', cursor, r.pairs.length, 5, n => {
      occurrence = n * 5;
      anchorSide = undefined;
      step = Math.floor((position() - 1) / columns());
      lanes();
      evidencePage(n);
    });
  }
  evidencePage(Math.floor(occurrence / 5));
  box.append(evidence, pagerBox);
  if (current.lookup) {
    const path = element('code', 'path');
    path.hidden = true;
    const reveal = action('quiet reveal', t('reveal'), () => {
      path.hidden = !path.hidden;
      path.textContent = path.hidden ? '' : current.lookup.get(r.id);
      reveal.textContent = t(path.hidden ? 'reveal' : 'conceal');
      reveal.setAttribute('aria-expanded', !path.hidden);
    });
    reveal.setAttribute('aria-expanded', 'false');
    box.append(reveal, path);
  } else box.append(element('p', 'small', t('absent')));
}

function conceal() {
  const path = document.querySelector('.path');
  if (path && !path.hidden) {
    path.hidden = true;
    path.textContent = '';
    const button = document.querySelector('.reveal');
    button.setAttribute('aria-expanded', 'false');
    button.textContent = t('reveal');
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) conceal(); });
window.addEventListener('pagehide', conceal);

const preview = $('export-box').querySelector('textarea');
function refresh() {
  $('feedback').textContent = '';
  preview.value = $('format').value === 'json'
    ? JSON.stringify(current.report, null, 2) + '\n' : markdown(current.report, lang);
  preview.scrollTop = 0;
}
$('format').onchange = refresh;
$('guide').onclick = () => { conceal(); $('help-box').showModal(); };
$('export').onclick = () => {
  conceal();
  refresh();
  $('export-box').showModal();
};
$('export-box').onclose = () => { preview.value = ''; };
for (const close of document.querySelectorAll('.close')) close.onclick = () => close.closest('dialog').close();
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(preview.value);
    $('feedback').textContent = t('copied');
  } catch {
    preview.focus();
    preview.select();
    $('feedback').textContent = t('manual');
  }
};
$('download').onclick = () => {
  const data = new Blob([preview.value], { type: 'application/octet-stream' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = 'harpair-report.' + $('format').value;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};

// Keep reading and keyboard order consistent with the stacked layout.
stacked.onchange = () => {
  const panel = $('detail');
  const workspace = panel.parentElement;
  if (stacked.matches) workspace.prepend(panel);
  else workspace.append(panel);
};
stacked.onchange();

$('lang').value = lang;
$('lang').onchange = () => {
  lang = $('lang').value;
  t = translator(lang);
  localize(lang);
  updateReady();
  $('announce').textContent = '';
  if (failure) fail(failure.id, failure.error);
  if (current) {
    summary.headline = analyze(current.report, lang).headline;
    displaySummary();
    render();
  }
};
$('lang').onchange();
