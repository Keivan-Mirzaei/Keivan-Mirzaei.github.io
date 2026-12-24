import { setAttribute, setText, shareParts } from './parts.mjs';
import { isBinding, read } from './values.mjs';
import { labelText } from './math.mjs';
import { onDispose } from './lifetime.mjs';

const svgNS = 'http://www.w3.org/2000/svg';
const series = [
  null,
  ['var(--widget-secondary, #386c96)', '8 5'],
  ['var(--widget-tertiary, #86577f)', '.5 6.5']
];

// One legend per graph. A solitary label remains an accessible name unless
// the author explicitly requests a legend.
export function createLegend(graph, { legend, at }) {
  if (legend === false) return;
  const mode = legend === undefined || legend === true ? 'top' : legend;
  if (!['top', 'direct', 'live'].includes(mode)) {
    throw new TypeError("Use legend: 'top', 'direct', 'live' or false.");
  }
  if (mode === 'live' && !Number.isFinite(at) && !isBinding(at) && typeof at !== 'function') {
    throw new TypeError("A live legend needs at: x, where x is a number, control or function.");
  }
  const doc = graph.ownerDocument;
  const entries = [];
  const uses = series.map(() => 0);
  let bar, selected, lastLayout, stackedAt = -1;

  function html(tag, part, parent) {
    const node = doc.createElement(tag);
    node.setAttribute('part', part);
    parent?.append(node);
    return node;
  }
  function select(entry) {
    selected = entry;
    for (const { key, path } of entries) {
      setAttribute(key, 'aria-pressed', key === selected?.key);
      setAttribute(path, 'data-muted', selected && path !== selected.path ? '' : null);
    }
  }
  function addKey(entry) {
    const { path, label } = entry;
    const key = entry.key = html('button', 'legend-key', bar);
    key.type = 'button';
    key.setAttribute('aria-pressed', 'false');
    const toggle = () => select(selected === entry ? null : entry);
    key.addEventListener('click', toggle);
    if (selected) setAttribute(path, 'data-muted', '');
    const sample = doc.createElementNS(svgNS, 'svg');
    sample.setAttribute('part', 'legend-sample');
    sample.setAttribute('aria-hidden', 'true');
    const line = doc.createElementNS(svgNS, 'line');
    const unshare = shareParts(path, line);
    entry.removeKey = () => {
      unshare();
      key.removeEventListener('click', toggle);
      key.remove();
      entry.key = entry.value = entry.removeKey = undefined;
    };
    for (const attr of ['stroke', 'stroke-width', 'stroke-linecap', 'stroke-dasharray']) {
      setAttribute(line, attr, path.getAttribute(attr));
    }
    line.setAttribute('x2', '100%');
    line.setAttribute('y1', '50%');
    line.setAttribute('y2', '50%');
    sample.append(line);
    key.append(sample);
    key.style.setProperty('--legend-color', path.getAttribute('stroke'));
    labelText(doc, label, html('span', 'legend-label', key));
    key.setAttribute('aria-label', entry.name);
    if (mode === 'live') entry.value = html('span', 'legend-value', key);
  }
  function mount() {
    const box = html('div', 'legend-plot');
    graph.replaceWith(box);
    box.append(graph);
    bar = html('div', 'legend', box);
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Highlight a curve');
    bar.setAttribute('data-legend', mode);
    if (mode === 'live') bar.className = 'results';
    for (const entry of entries) addKey(entry);
  }

  // End labels share one column. Keep their targets separate when endpoints
  // coincide, reverting to a wrapping key when there is too little height.
  function place() {
    const viewBox = graph.getAttribute('viewBox');
    const layout = viewBox + ':' + entries.length;
    if (layout !== lastLayout) {
      lastLayout = layout;
      // Moving the keys above the plot gives the SVG more room. Only retry
      // the side column once the *container* itself has grown.
      const width = bar.parentNode.clientWidth;
      if (width > stackedAt) {
        const height = Number(viewBox.split(' ')[3]);
        const full = entries.length * 44 > height || entries.some(({ key }) => key.scrollHeight > 44);
        stackedAt = full ? width : -1;
        setAttribute(bar, 'data-stacked', full ? '' : null);
      }
    }
    if (stackedAt >= 0) return;
    const height = Number(viewBox.split(' ')[3]);
    const order = entries.slice().sort((a, b) => a.y - b.y);
    let next = 0;
    order.forEach(({ key, y }, i) => {
      const top = Math.max(next, Math.min(y - 22, height - (order.length - i) * 44));
      if (key.style.getPropertyValue?.('--legend-top') !== top + 'px') key.style.setProperty('--legend-top', top + 'px');
      next = top + 44;
    });
  }

  // A key is outside its curve's SVG subtree. Remove it separately and
  // unwrap the plot when an automatic legend falls back to a single series.
  function remove(entry) {
    entries.splice(entries.indexOf(entry), 1);
    uses[entry.style]--;
    if (!bar) return;
    entry.removeKey?.();
    const unmount = !entries.length || (legend === undefined && entries.length === 1);
    if (selected === entry || (unmount && selected)) select(null);
    if (unmount) {
      bar.parentNode.replaceWith(graph);
      for (const item of entries) item.removeKey();
      bar = lastLayout = undefined;
      stackedAt = -1;
    } else if (mode === 'direct') {
      stackedAt = -1;
      place();
    }
  }

  return (path, options, fn) => {
    if (!options.label) return;
    // Reuse a vacated style without recoloring the surviving curves.
    const style = uses.indexOf(Math.min(...uses));
    const entry = { path, label: String(options.label), name: path.getAttribute('aria-label'), y: 0, style };
    const defaults = series[style];
    if (defaults && options.color == null) {
      path.setAttribute('stroke', defaults[0]);
      if (options.dash == null) path.setAttribute('stroke-dasharray', defaults[1]);
    }
    uses[style]++;
    entries.push(entry);
    onDispose(() => remove(entry));
    if (bar) addKey(entry);
    else if (legend !== undefined || entries.length === 2) mount();
    if (mode === 'direct') return y => {
      entry.y = Number.isFinite(y) ? y : 0;
      if (entry === entries.at(-1)) place();
    };
    if (mode === 'live') return () => {
      const x = read(at);
      const y = Number.isFinite(x) ? fn(x) : NaN;
      const text = Number.isFinite(y) ? (Math.abs(y) < .005 ? '0.00' : y.toFixed(2).replace('-', '−')) : '—';
      setText(entry.value, text);
      setAttribute(entry.key, 'aria-label', entry.name + ' ' + text);
    };
  };
}
