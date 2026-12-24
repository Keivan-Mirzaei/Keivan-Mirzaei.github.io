import { setAttribute, setText } from './parts.mjs';
import { clamp } from './values.mjs';
import { onDispose } from './lifetime.mjs';

const decimal = n => (Math.abs(n) < .005 ? '0.00' : Math.abs(n) >= 1e6 ? n.toExponential(2) : n.toFixed(2)).replace('-', '−');
const labels = new WeakMap();

// The outer viewport keeps the label above other marks, even at a plot's clipped edges.
function makeLabel(doc, svg, caption) {
  const make = tag => doc.createElementNS('http://www.w3.org/2000/svg', tag);
  const group = make('g'), rect = make('rect'), text = make('text'), pair = make('tspan');
  group.setAttribute('part', 'point-coordinates');
  group.setAttribute('aria-hidden', 'true');
  group.setAttribute('pointer-events', 'none');
  text.setAttribute('dominant-baseline', 'central');
  if (caption) {
    const name = make('tspan');
    name.textContent = caption.textContent;
    setAttribute(name, 'fill', caption.getAttribute('fill'));
    setAttribute(text, 'font-size', caption.getAttribute('font-size'));
    pair.setAttribute('dx', 5);
    text.append(name);
  }
  text.append(pair);
  group.append(rect, text);
  svg.append(group);
  if (!labels.has(svg)) labels.set(svg, new Map());
  const boxes = labels.get(svg);
  let shape, width, height;
  function place(p, x, y) {
    const value = setText(pair, '(' + decimal(p[0]) + ', ' + decimal(p[1]) + ')');
    // Tabular digits keep the same width while moving. Measure only on a change
    // of magnitude or sign, never on every pointer movement.
    const signature = value.replace(/\d/g, '0');
    if (signature !== shape) {
      shape = signature;
      const radius = parseFloat(doc.defaultView?.getComputedStyle?.(text).fontSize) || 16;
      height = 2 * radius;
      width = Math.ceil(text.getComputedTextLength?.() || value.length * 9) + 22;
      setAttribute(rect, 'width', width);
      setAttribute(rect, 'height', height);
      setAttribute(rect, 'rx', radius);
      setAttribute(text, 'x', 11);
      setAttribute(text, 'y', radius);
    }
    const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
    const scale = Math.max(0, Math.min(1, (w - 8) / width, (h - 8) / height));
    const dx = width * scale, dy = height * scale;
    const right = w - dx - 4, bottom = h - dy - 4;
    // Prefer beside the point. Try the other sides if a second point on the
    // same slider has a label there, or there isn't room on a narrow screen.
    const top = clamp(y - dy, 4, bottom), center = clamp(x - dx / 2, 4, right);
    const choices = [[x + 24, top], [x - 24 - dx, top], [center, y - dy - 24], [center, y + 24]];
    function fits([a, b]) {
      if (a < 4 || b < 4 || a > right || b > bottom) return false;
      for (const [other, box] of boxes) {
        if (other !== group && a < box.right && a + dx > box.left && b < box.bottom && b + dy > box.top) return false;
      }
      return true;
    }
    const [a, b] = choices.find(fits) ?? [center, clamp(y > h / 2 ? y - dy - 24 : y + 24, 4, bottom)];
    boxes.set(group, { left: a, top: b, right: a + dx, bottom: b + dy });
    setAttribute(group, 'transform', 'translate(' + a + ' ' + b + ') scale(' + scale + ')');
  }
  return { place, remove() { boxes.delete(group); group.remove(); } };
}

export function pointCoordinates(api, svg, node, caption, bindings, handle) {
  const sliders = bindings.filter(binding => binding?.input?.type === 'range');
  let label, active, p, x, y;
  function render() {
    if (p && (active || sliders.some(binding => binding.playback)) && node.style.display !== 'none') {
      label ??= makeLabel((api.host ?? api.root).ownerDocument, svg, caption);
      if (caption) setAttribute(caption, 'data-inspecting', '');
      label.place(p, x, y);
    } else if (label) {
      label.remove();
      label = null;
      if (caption) caption.removeAttribute('data-inspecting');
    }
  }
  handle.inspect = level => { active = level; render(); };
  // The label sits in the outer viewport, outside the removed mark. A
  // playback control can still be active while its drawing is detached.
  onDispose(() => {
    delete handle.inspect;
    p = undefined;
    render();
  });
  return (position, px, py) => { p = position; x = px; y = py; render(); };
}
