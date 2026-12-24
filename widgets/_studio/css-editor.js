// Keep examples in plain CSS. An author can use the same rules in a page,
// in a Quarto stylesheet or in an exported scene.
const cssParts = {
  controls: ['The row of sliders, menus and buttons.', 'gap: 1rem;'],
  button: ['Action and playback buttons.', 'border-radius: 2rem;'],
  curve: ['A function or parametric curve.', 'stroke-width: 4;'],
  dot: ['A point in a geometry or 3D scene.', 'fill: #cb5829;'],
  formula: ['A formula or matrix in the views area.', 'font-size: 1.5em;'],
  widget: ['The outer grid of views, controls and results.', 'gap: 1.5rem;'],
  'layout-body': ['The main view and its sidebars.', 'gap: 1rem;'],
  sidebar: ['A group of controls or readouts beside the figure.', 'gap: 1rem;'],
  views: ['The area containing the figure and formulas.', 'gap: 1rem;'],
  results: ['The group of live readouts.', 'justify-content: center;'],
  control: ['One control and its label.', 'gap: .5rem;'],
  'control-label': ['The name of a control.', 'font-weight: 600;'],
  'control-value': ['The current slider value.', 'color: #7251bc;'],
  input: ['A slider, menu or checkbox.', 'cursor: pointer;'],
  'menu-button': ['The button showing the current dropdown value.', 'background: #d7e3d8;'],
  menu: ['The dropdown list.', 'border-radius: 1rem;'],
  'menu-option': ['One option in a dropdown.', 'min-height: 3rem;'],
  choices: ['A segmented control.', 'background: #d7e3d8;'],
  'choice-option': ['One segment of a choice control.', 'font-weight: 500;'],
  'play-button': ['The round play, pause and replay button.', 'background: #285b46; color: white;'],
  dial: ['Circular slider face and hand.', 'color: #7251bc;'],
  'dial-button': ['The circular play and pause button beside a dial.', 'background: #7251bc; color: white;'],
  playback: ['A playback slider and its buttons.', 'gap: 1rem;'],
  history: ['The undo, redo and reset buttons.', 'gap: .5rem;'],
  'step-controls': ['Navigation for a guided lesson.', 'padding-top: 1rem;'],
  'step-next': ['The forward button in a guided lesson.', 'border-radius: 2rem;'],
  'step-count': ['The current step and total.', 'font-weight: 500;'],
  'step-choice': ['A step dot or name.', 'color: #285b46;'],
  'step-caption': ['The spoken label for the current step.', 'position: static; width: auto; height: auto; clip-path: none;'],
  result: ['One readout with its label.', 'gap: .5rem;'],
  'result-label': ['The name of a readout.', 'font-weight: 500;'],
  'result-value': ['The value of a readout.', 'color: #7251bc;'],
  axis: ['An axis line.', 'stroke: #536075;'],
  grid: ['A grid line or the board in a grid widget.', 'stroke: #536075;'],
  tick: ['Tick labels on the axes.', 'font-size: 12px;'],
  'axis-label': ['The title of an axis.', 'font-weight: 600;'],
  tangent: ['The tangent to a curve.', 'stroke: #cb5829;'],
  integral: ['The region for a definite integral.', 'fill: #7251bc;'],
  point: ['A point on a plot created by s.plot.', 'fill: #cb5829;'],
  'point-label': ['Text beside a point.', 'font-size: 14px;'],
  'point-coordinates': ['Coordinates revealed when a point is active.', 'opacity: .9;'],
  'drag-halo': ['The halo around a draggable point.', 'fill-opacity: .25;'],
  shaft: ['A segment or the shaft of an arrow.', 'stroke-width: 3;'],
  polygon: ['A triangle or polygon.', 'fill: none;'],
  circle: ['A circle in a geometry scene.', 'stroke-width: 3;'],
  semicircle: ['The arc of a semicircle.', 'stroke-width: 3;'],
  'angle-label': ['The displayed angle measure.', 'font-weight: 600;'],
  'scene-layout': ['A group of scene objects.', 'gap: 1rem;'],
  'scene-row': ['A horizontal group.', 'gap: 1rem;'],
  'scene-column': ['A vertical group.', 'gap: 1rem;'],
  'scene-grid': ['A grid of scene objects.', 'gap: 1rem;'],
  'scene-choice': ['A selectable scene object.', 'border-radius: .75rem;']
};
const cssTheme = {
  '--widget-accent': ['Accent color for interactive controls and geometry.', '#7251bc'],
  '--widget-secondary': ['A contrasting color for a second series or construction.', '#297d7b'],
  '--widget-ink': ['Text and foreground color.', '#253040'],
  '--widget-font': ['Font family for controls and labels.', 'system-ui, sans-serif'],
  '--widget-border': ['Borders and separators.', '#d5d4ed'],
  '--widget-surface': ['Widget and control backgrounds and label outlines.', '#f6f5fc'],
  '--widget-sidebar': ['Width of a left or right sidebar.', '12rem'],
  '--widget-math': ['Color for formulas.', '#54419a'],
  '--widget-button': ['Background for primary, playback and next-step buttons.', '#54419a'],
  '--widget-button-ink': ['Text and icons on primary, playback and next-step buttons.', 'white'],
  '--widget-axis': ['Axis line color. Use ::part(axis-label) for labels.', '#536075'],
  '--widget-grid': ['Grid line color.', '#536075'],
  '--widget-curve': ['Default curve color for s.axes and s.plot.', '#7251bc'],
  '--widget-curve-width': ['Default curve thickness for s.axes and s.plot.', '3px'],
  '--widget-point': ['Default color for plot points and draggable geometry points.', '#cb5829'],
  '--widget-dial-size': ['Diameter of the dial and its playback button.', '60px'],
  '--geometry-accent': ['Primary color for geometry and graphs on s.axes.', '#7251bc'],
  '--geometry-highlight': ['Highlights in geometry and the draggable center of a vector field.', '#cb5829'],
  '--geometry-polygon-dash': ['Default polygon outline pattern. Use none for solid lines.', '6 4'],
  '--geometry-guide': ['Guide lines and arcs.', '#798a9d'],
  '--geometry-ink': ['Text, points and segments.', '#253040'],
  '--geometry-paper': ['Outlines behind labels.', 'white']
};

// The studio accepts literal tag names containing periods, which need
// escaping in a selector to distinguish them from classes.
function cssTarget(tag) {
  return (tag || 'my-scene').replaceAll('.', '\\.');
}
function cssStarter(tag, parts = []) {
  const target = cssTarget(tag);
  const rules = [target + ' {\n  --widget-accent: #7251bc;\n}'];
  const add = (part, value) => rules.push(target + '::part(' + part + ') {\n  ' + value + '\n}');
  if (parts.includes('control') || parts.includes('button')) add('controls', 'gap: 1rem;');
  if (parts.includes('curve')) add('curve', 'stroke-width: 4;');
  else if (parts.includes('dot')) add('dot', 'fill: #7251bc;');
  else if (parts.includes('formula')) add('formula', 'font-size: 1.5em;');
  else add('widget', 'gap: 1.5rem;');
  if (parts.includes('button')) add('button', 'border-radius: 2rem;');
  else if (parts.includes('control-label')) add('control-label', 'font-weight: 600;');
  return rules.join('\n\n');
}

function cssContext(source, cursor = source.length, explicit = false, tag, parts = [], classes = new Set()) {
  // Suggestions are derived from the caret and public part names. Never insert
  // student CSS in the studio itself, even to parse it.
  let literal = false;
  const left = source.slice(0, cursor).replace(/\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?/g, s => {
    literal = s.startsWith('/*') ? s.length < 4 || !s.endsWith('*/') : s.length < 2 || !s.endsWith(s[0]);
    return ' '.repeat(s.length);
  });
  if (literal) return { options: [] };
  const selector = left.match(/::(?:p|pa|par|part|part\(\s*([\w-]*))?$/i);
  const variable = left.match(/--[\w-]*$/);
  const exact = left.match(/::part\(\s*([\w-]+)\s*\)$/)?.[1];
  const block = left.lastIndexOf('{') > left.lastIndexOf('}');
  const value = /var\(\s*$/i.test(left.slice(0, variable?.index ?? cursor));
  const part = Boolean(selector || exact || (!variable && !block && !value));
  const target = cssTarget(tag);
  const actual = new Set(parts.filter(name => /^[a-z_][\w-]*$/i.test(name)));
  const named = name => part && actual.has(name) && classes.has(name);

  function entry(name) {
    const signature = part ? target + '::part(' + name + ')' : name;
    const catalog = part ? cssParts : cssTheme;
    const [description, value] = Object.hasOwn(catalog, name) ? catalog[name] : [
      named(name) ? "A part named with .class('" + name + "')." : 'A part exposed by this scene.', 'opacity: .8;'
    ];
    const example = part ? signature + ' { ' + value + ' }' : target + ' { ' + name + ': ' + value + '; }';
    const suffix = named(name) ? ' · .class()' : part && actual.has(name) ? ' · this scene' : '';
    return { name, signature, description, example, suffix };
  }
  if (!selector && !variable && !explicit) {
    return { options: [], hint: exact ? entry(exact) : undefined };
  }

  const prefix = (selector?.[1] ?? variable?.[0] ?? '').toLowerCase();
  const from = selector?.index ?? variable?.index ?? cursor;
  const before = left.slice(0, from);
  const names = part ? [...new Set([...Object.keys(cssParts), ...actual])] : Object.keys(cssTheme);
  // Filter case-insensitively but insert exactly the name exposed by .class().
  const priority = name => name.toLowerCase() === prefix ? 3 : named(name) ? 2 : Number(actual.has(name));
  const options = names.filter(name => name.toLowerCase().startsWith(prefix))
    .sort((a, b) => priority(b) - priority(a)).map(entry);
  const host = part && !before.split(/[{};,]/).at(-1).trim() ? target : '';
  return { options, from, part, host, value };
}

function cssEdit(source, cursor, context, item) {
  const { from, part, host, value } = context;
  const tail = source.slice(cursor);
  const suffix = part || value ? /^[\w-]*\)?/ : /^[\w-]*/;
  const to = cursor + tail.match(suffix)[0].length;
  const rest = source.slice(to);
  let text = item.name;
  let end = '';
  if (part) {
    text = host + '::part(' + item.name + ')';
    if (!rest.trim()) {
      const indent = source.slice(0, from).split('\n').at(-1).match(/^\s*/)[0];
      text += ' {\n' + indent + '  ';
      end = '\n' + indent + '}';
    }
  } else if (value) text += ')';
  else if (!/^\s*:/.test(rest)) text += ': ';
  return { from, to, text: text + end, caret: from + text.length };
}

function cssHighlight(source) {
  // Split highlighted tokens across rows so a multi-line comment never
  // interferes with line numbering or caret measurements.
  const tokens = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|::part\([\w-]*\)?|--[\w-]+|[\w-]+(?=\s*:)|#[a-f\d]{3,8}\b|-?(?:\d*\.)?\d+(?:%|[a-z]+)?|[a-z][\w-]*(?=\s*\{|\()/gi;
  const rows = [''];
  function append(value, kind) {
    const lines = value.split('\n');
    lines.forEach((line, i) => {
      if (i) rows.push('');
      if (line) rows[rows.length - 1] += kind ? '<span class="' + kind + '">' + escape(line) + '</span>' : escape(line);
    });
  }
  let cursor = 0;
  for (const match of source.matchAll(tokens)) {
    append(source.slice(cursor, match.index));
    const word = match[0];
    const kind = word.startsWith('/*') ? 'comment' : /^['"]/.test(word) ? 'string' :
      /^[#.\d]|^-\d/.test(word) ? 'number' : word.startsWith('--') || /^\s*:(?!:)/.test(source.slice(match.index + word.length)) ? 'keyword' : 'function';
    append(word, kind);
    cursor = match.index + word.length;
  }
  append(source.slice(cursor));
  return rows.map(line => '<span class="line">' + (line || ' ') + '</span>').join('');
}

function setupCssEditor({ onChange, onSwitch, tag, getParts = () => [], getClasses = () => new Set() }) {
  const field = byId('css-code');
  const mirror = byId('css-paint');
  const starter = byId('css-starter');
  const tabs = { js: byId('js-tab'), css: byId('css-tab') };
  let language = 'js';
  let classes;

  function align() {
    mirror.scrollTop = field.scrollTop;
    mirror.scrollLeft = field.scrollLeft;
  }
  function placeholder() {
    if (!field.value) field.placeholder = '/* Example CSS */\n' + cssStarter(tag(), getParts());
  }
  function refresh() {
    classes = getClasses();
    placeholder();
  }
  function render() {
    starter.hidden = Boolean(field.value.trim());
    placeholder();
    mirror.innerHTML = cssHighlight(field.value);
    align();
  }
  field.addEventListener('input', () => { render(); onChange(field.value); });
  field.addEventListener('scroll', align);
  field.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      byId('run').click();
    }
  });
  const helper = setupAssistant({
    code: field, paint: mirror, panel: byId('css-assist'), label: 'CSS suggestions',
    getContext: (source, cursor, explicit) => cssContext(source, cursor, explicit, tag(), getParts(), classes),
    getEdit: cssEdit
  });
  starter.addEventListener('click', () => {
    if (field.value.trim()) return;
    const text = cssStarter(tag(), getParts());
    field.focus();
    helper.insert({ from: 0, to: field.value.length, text, caret: text.length });
  });

  function select(next, focus = false) {
    if (next !== language) {
      language = next;
      const css = next === 'css';
      helper.reset();
      for (const [key, tab] of Object.entries(tabs)) {
        tab.setAttribute('aria-selected', key === next);
        tab.tabIndex = key === next ? 0 : -1;
      }
      byId('source').hidden = byId('assist').hidden = css;
      byId('css-source').hidden = byId('css-tools').hidden = !css;
      if (css) {
        refresh();
        align();
      }
      onSwitch(next);
    }
    if (focus) byId(next === 'css' ? 'css-code' : 'code').focus();
  }
  for (const [key, tab] of Object.entries(tabs)) {
    tab.addEventListener('click', () => select(key));
    tab.addEventListener('keydown', event => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 'js' : event.key === 'End' ? 'css' : key === 'css' ? 'js' : 'css';
      select(next);
      tabs[next].focus();
    });
  }
  function load(text) {
    helper.reset();
    field.value = text ?? '';
    field.scrollTop = field.scrollLeft = 0;
    render();
  }
  return { select, get language() { return language; }, load, refresh, reset: helper.reset };
}
