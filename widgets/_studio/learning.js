const stages = Array.from(byId('steps').querySelectorAll('a'));
const prompts = [
  'The point on the bank connects the two parts of the route. Dragging it changes both segments.',
  'The displayed length is the sum of the two segments. Each drag recomputes both distances.',
  'The reflected segment has the same length as the original. The route is shortest when the reflected segments form a straight line.'
];
for (const [i, prompt] of prompts.entries()) {
  examples[stages[i].hash.slice(1)] = [...examples['shortest-path'].slice(0, 2), prompt];
}

function make(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(text, target) {
  const el = make('a', text);
  el.href = '#' + target;
  return el;
}
function action(text, fn, className) {
  const el = make('button', text, className);
  el.type = 'button';
  el.addEventListener('click', fn);
  return el;
}

// The outline, reader and editor all use the same lesson IDs.
function recall(key) {
  try { return JSON.parse(localStorage.getItem('mathwidgets.learn.' + key)); }
  catch { return null; }
}
function remember(key, value) {
  try { localStorage.setItem('mathwidgets.learn.' + key, JSON.stringify(value)); }
  catch { /* Reading and editing also work without browser storage. */ }
}
let lastTopic = recall('last');
const chapters = [...new Set(course.map(([level]) => level))];
function position(index) {
  const [level] = course[index];
  return (chapters.indexOf(level) + 1) + '.' + (index - course.findIndex(item => item[0] === level) + 1);
}
function buildCourse() {
  const outline = byId('course');
  outline.replaceChildren();
  const current = course.some(([, id]) => id === lastTopic) ? lastTopic : course[0][1];
  let group, section, list;
  course.forEach(([level, id, title], index) => {
    if (level !== group) {
      group = level;
      section = make('section');
      list = make('nav');
      list.setAttribute('aria-label', level);
      const heading = make('h3');
      heading.append(make('span', chapters.indexOf(level) + 1), level);
      section.append(heading, list);
      outline.append(section);
    }
    const item = link('', 'topic-' + id);
    item.append(make('span', title), make('i'), make('small', position(index)));
    if (id === current) {
      item.setAttribute('aria-current', 'step');
      section.className = 'current';
      byId('resume').href = item.href;
      byId('resume').textContent = (lastTopic === id ? 'Resume ' : 'Start ') + position(index) + ' →';
    }
    list.append(item);
  });
}

// Code examples stay literal. Only explicitly delimited TeX becomes MathML.
function lessonText(id, text) {
  const parts = text.split(/(`[^`]*`|\\\(.+?\\\))/g);
  byId(id).replaceChildren(...parts.map(part => {
    if (part.startsWith('`')) return make('code', part.slice(1, -1));
    if (part.startsWith('\\(')) return MathWidgets.inlineMath(part.slice(2, -2));
    return part;
  }));
}

window.addEventListener('message', event => {
  const view = byId('reader-preview').firstElementChild;
  if (!view || event.source !== view.contentWindow) return;
  const { type, height } = event.data ?? {};
  if (type === 'scene-size' && Number.isFinite(height)) {
    view.style.height = Math.min(3000, Math.max(1, height)) + 'px';
  }
});

function renderLesson(index) {
  const [level, id, title] = course[index];
  const note = lessons[id];
  lastTopic = id;
  remember('last', id);
  byId('chapter').textContent = position(index) + ' · ' + level;
  byId('reader-title').textContent = title;
  byId('lead').textContent = note.lead;
  const view = make('iframe');
  view.title = title;
  view.setAttribute('sandbox', 'allow-scripts');
  view.srcdoc = documentFor(sources[id], true, styles[id], undefined, title);
  byId('reader-preview').replaceChildren(view);
  lessonText('instruction', note.prompt);
  byId('term').textContent = note.term;
  lessonText('definition', note.definition);
  byId('example-title').textContent = note.exampleTitle;
  lessonText('example', note.example);
  byId('snippet').textContent = note.snippet;
  byId('open-lesson').href = lessonLink(id);
  byId('scene-code').open = false;
  byId('scene-js').textContent = sources[id];
  byId('scene-css').hidden = !styles[id];
  byId('scene-css').querySelector('code').textContent = styles[id] ?? '';
  const prev = course[index - 1], next = course[index + 1];
  byId('reader-nav').replaceChildren(
    prev ? link('← ' + prev[2], 'topic-' + prev[1]) : link('← Course contents', 'learn'),
    next ? link(next[2] + ' →', 'topic-' + next[1]) : link('Finish course →', 'learn')
  );
}

function searchText(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}
function searchTerms(value) {
  return searchText(value.trim()).split(/\s+/);
}

function setupGallery() {
  const filters = byId('filters');
  const search = byId('find-example');
  const topics = new Set(['All']);
  let selected = 'All';
  const cards = Array.from(byId('examples').querySelectorAll('a'), card => {
    const [title, topic, note] = examples[card.id];
    topics.add(topic);
    const svg = card.querySelector('svg');
    svg.setAttribute('aria-hidden', 'true');
    card.replaceChildren(svg, make('strong', title), make('span', topic));
    const text = searchText([title, topic, note, sources[card.id], styles[card.id]].join(' '));
    return { card, topic, text };
  });
  function refresh() {
    let count = 0;
    const terms = searchTerms(search.value);
    for (const { card, topic, text } of cards) {
      const matches = (selected === 'All' || selected === topic) && terms.every(term => text.includes(term));
      card.hidden = !matches;
      if (matches) count++;
    }
    byId('no-matches').hidden = count > 0;
    for (const b of filters.children) b.setAttribute('aria-pressed', b.textContent === selected);
  }
  for (const topic of topics) filters.append(action(topic, () => { selected = topic; refresh(); }));
  search.addEventListener('input', refresh);
  refresh();
}

function setupReference() {
  const search = byId('find-api'), filter = byId('api-type'), list = byId('results');
  const entries = widgetCatalog.map(item => ({
    item, text: searchText([item.signature, item.type, item.description, item.example].join(' '))
  }));
  const types = [...new Set(widgetCatalog.map(item => item.type))].sort();
  for (const type of types) {
    const name = type.replace(/[A-Z]/g, c => ' ' + c.toLowerCase());
    filter.add(new Option(name[0].toUpperCase() + name.slice(1), type));
  }
  const related = {
    attach: 'start-point', viewOf: 'start-steps', point: 'start-point', pointView: 'start-point',
    graph: 'start-graph', surface: 'start-space', parametric3d: 'space-lab', point3d: 'space-lab',
    theme: 'theme-lab',
    class: 'descent-lab', button: 'descent-lab', readout: 'descent-lab',
    layout: 'layout-lab', column: 'start-layout', controls: 'start-layout', views: 'start-layout', results: 'start-layout',
    space: 'space-lab', matrix: 'matrix-lab', vector: 'matrix-lab', vectorField: 'field-lab', transform: 'matrix-lab',
    parametric: 'rose-lab', curvePoint: 'rose-lab', steps: 'tangent-lab', step: 'tangent-lab',
    axes: 'tangent-lab', curve: 'tangent-lab', tangent: 'tangent-lab', integral: 'integral-lab',
    angle: 'thales-demo', arc: 'thales-demo', semicircle: 'thales-demo', triangle: 'thales-demo',
    project: 'mirror-lab', reflect: 'mirror-lab', intersection: 'shortest-path', segment: 'shortest-path',
    segmentPoint: 'shortest-path', math: 'integral-lab', plot: 'descent-lab', history: 'descent-lab',
    select: 'cups-scene', selection: 'cups-scene', grid: 'cups-scene', row: 'start-layout', lerp: 'bezier-lab',
    circle: 'manim-demo', arrow: 'unit-circle', rotate: 'transform-lab', slider: 'manim-demo'
  };
  function renderRow(item) {
    const row = make('div', undefined, 'api-entry');
    const info = make('div');
    info.append(make('code', item.signature), make('p', item.description), make('pre', item.example));
    const actions = make('div');
    const demo = item.name === 'class' ? related.class : related[item.type] ?? related[item.name] ?? 'transform-lab';
    const copy = action('Copy line', () => copyText(item.example));
    actions.append(copy, link('Related scene →', demo));
    row.append(info, actions);
    return row;
  }
  function refresh() {
    const terms = searchTerms(search.value);
    const rows = new Map();
    for (const entry of entries) {
      const { item, text } = entry;
      if (filter.value && item.type !== filter.value) continue;
      if (rows.has(item.signature) || !terms.every(term => text.includes(term))) continue;
      entry.row ??= renderRow(item);
      rows.set(item.signature, entry.row);
    }
    list.replaceChildren(...rows.values());
    byId('match-count').textContent = rows.size === 1 ? '1 result' : rows.size + ' results';
    if (!rows.size) list.append(make('p', 'Try another object or search for a method such as point.', 'empty'));
  }
  search.addEventListener('input', refresh);
  filter.addEventListener('change', refresh);
  refresh();
}
