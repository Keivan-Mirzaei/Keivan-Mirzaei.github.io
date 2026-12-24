import { isMark } from './presentation.mjs';
import { checkSize } from './grid.mjs';
import { setAttribute, styleable } from './parts.mjs';

// Scene objects can be plain elements or instances exposing an .element.
// A layout keeps the original instances, so their own methods stay available.
export function createObjects(w, resolve) {
  const controls = new WeakMap();

  function elementOf(item) {
    if (['views', 'controls', 'results'].includes(item)) return w[item];
    const element = resolve?.(item) ?? item?.element ?? item;
    if (element?.nodeType !== 1 || element.ownerSVGElement || isMark(element)) {
      throw new TypeError('Place a whole view, control or readout in a layout. For a drawing, use the axes or s.views.');
    }
    if (element.localName === 'output' && element.className === 'result-value') return element.parentNode;
    if (element.parentNode?.getAttribute?.('part') === 'legend-plot') return element.parentNode;
    return element;
  }

  function positiveInteger(value, name) {
    if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(name + ' must be a positive integer.');
  }

  function layout(items, kind, columns) {
    if (!items.length) throw new TypeError('Give the layout at least one item.');
    const children = items.map(elementOf).map(child => controls.get(child) ?? child);
    if (new Set(children).size !== children.length) throw new Error('Place each item only once in a layout.');
    const element = w.host.ownerDocument.createElement('div');
    element.className = 'scene-layout';
    element.setAttribute('part', 'scene-layout scene-' + kind);
    if (columns) {
      element.dataset.columns = columns;
      element.style.setProperty('--scene-columns', columns);
    }
    element.append(...children);
    w.view(element);
    Object.defineProperty(items, 'element', { value: element });
    return Object.freeze(styleable(items, element));
  }

  function group(...items) {
    return layout(items, 'group');
  }

  function arrange(items, kind) {
    const [count, make] = items;
    if (typeof count !== 'number') return layout(items, kind);
    positiveInteger(count, 'Item count');
    checkSize(count);
    if (typeof make !== 'function' || items.length !== 2) {
      throw new TypeError('Use s.' + kind + '(count, make) or pass the items directly.');
    }
    return layout(Array.from({ length: count }, (_, i) => make(i)), kind, kind === 'row' ? count : 1);
  }

  function grid(rows, columns, make) {
    positiveInteger(rows, 'Row count');
    positiveInteger(columns, 'Column count');
    checkSize(rows * columns);
    if (typeof make !== 'function') throw new TypeError('Use s.grid(rows, columns, make).');
    const items = Array.from({ length: rows * columns }, (_, i) =>
      make(Math.floor(i / columns), i % columns));
    return layout(items, 'grid', columns);
  }

  function select(items, { limit = Infinity } = {}) {
    if (limit !== Infinity) positiveInteger(limit, 'Selection limit');
    const picked = w.state([], { history: false });
    const buttons = new Map();

    function toggle(item) {
      if (picked.value.includes(item)) picked.value = picked.value.filter(other => other !== item);
      else if (picked.value.length < limit) picked.value = [...picked.value, item];
    }

    for (const item of items) {
      const element = elementOf(item);
      if (controls.has(element)) throw new Error('A scene object can belong to only one selection.');
      const isButton = element.localName === 'button';
      const interactive = 'a[href], button, input, select, textarea, summary, [contenteditable="true"]';
      if ((!isButton && element.matches(interactive)) || element.querySelector(interactive)) {
        throw new Error('Selectable objects must be visual content or a single button.');
      }
      const button = isButton ? element : w.host.ownerDocument.createElement('button');
      if (element.parentNode) {
        if (!isButton) element.replaceWith(button);
      } else {
        w.view(button);
      }
      if (!isButton) button.append(element);
      button.type = 'button';
      button.classList.add('scene-choice');
      button.part.add('scene-choice');
      button.addEventListener('click', () => w.act(() => toggle(item)));
      buttons.set(item, { button, element });
      controls.set(element, button);
    }

    w.watch(() => {
      let index = 0;
      for (const [item, { button, element }] of buttons) {
        index++;
        const selected = picked.value.includes(item);
        setAttribute(button, 'aria-pressed', selected);
        setAttribute(button, 'aria-disabled', !selected && picked.value.length >= limit);
        // Without an explicit label, use the object's own visible text or description.
        const label = item !== element ? item.label : undefined;
        if (label != null) setAttribute(button, 'aria-label', typeof label === 'function' ? label.call(item) : label);
        else if (element !== button && element.hasAttribute('aria-label')) {
          setAttribute(button, 'aria-label', element.getAttribute('aria-label'));
        } else if (!button.textContent.trim() && !button.hasAttribute('aria-label') && !button.hasAttribute('aria-labelledby')
          && !button.querySelector('img[alt], [aria-label], [aria-labelledby]')) {
          setAttribute(button, 'aria-label', 'Item ' + index);
        }
      }
    });

    function clear({ focus = false } = {}) {
      if (!picked.value.length) return;
      if (focus) buttons.get(picked.value[0]).button.focus({ preventScroll: true });
      picked.value = [];
    }
    w.onRestore(() => clear());
    return {
      get length() { return picked.value.length; },
      has: item => picked.value.includes(item),
      map: fn => picked.value.map(fn),
      [Symbol.iterator]: () => picked.value[Symbol.iterator](),
      clear
    };
  }
  return {
    group, grid, select,
    layoutElement(item) {
      const element = elementOf(item);
      return controls.get(element) ?? element;
    },
    row: (...items) => arrange(items, 'row'),
    column: (...items) => arrange(items, 'column')
  };
}
