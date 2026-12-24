// SVG has painter's order. Only the renderer's layer containers are transparent
// to ordering. A segment, a mesh, a set of bars, etc. each occupy one place.
const views = new WeakSet();
const layers = new WeakSet();
const captions = new WeakMap();
const owners = new WeakMap();

export function drawingLayers(view, ...containers) {
  views.add(view);
  for (const layer of containers) layers.add(layer);
}

export function pairCaption(mark, text) {
  captions.set(mark, text);
  owners.set(text, mark);
}

function drawingOf(node) {
  let parent = node.parentNode;
  while (layers.has(parent)) parent = parent.parentNode;
  if (views.has(parent)) return parent;
}

function painted(view) {
  const order = [];
  function visit(layer) {
    for (const node of layer.children) {
      if (layers.has(node)) visit(node);
      else if (!owners.has(node) && node.localName !== 'defs' &&
               node.getAttribute('part') !== 'point-coordinates') order.push(node);
    }
  }
  visit(view);
  return order;
}

// A curve can cross an unclipped point without changing its local coordinates.
// Split only the layer shells at the insertion boundary. The real marks, their
// event listeners and every renderer reference keep their original identity.
const original = new WeakMap();
const viewports = new WeakMap();
function shell(layer) {
  const source = original.get(layer) ?? layer;
  const copy = layer.cloneNode(false);
  original.set(copy, source);
  layers.add(copy);
  if (layer.localName === 'svg') {
    if (!viewports.has(source)) viewports.set(source, new Set());
    viewports.get(source).add(copy);
  }
  return copy;
}

export function syncViewport(viewport) {
  const others = viewports.get(viewport);
  if (!others?.size) return;
  for (const key of ['x', 'y', 'width', 'height', 'viewBox']) {
    const value = viewport.getAttribute(key);
    if (value !== null) for (const copy of others) copy.setAttribute(key, value);
  }
}

function prune(layer) {
  // Original layers can still receive new marks after an ordering operation.
  while (original.has(layer) && !layer.firstChild) {
    const parent = layer.parentNode;
    viewports.get(original.get(layer))?.delete(layer);
    layer.remove();
    layer = parent;
  }
}

export function removeDrawing(node) {
  const layer = node.parentNode;
  node.remove();
  prune(layer);
}

function move(parent, node, before) {
  if (node === before || (node.parentNode === parent && node.nextSibling === before)) return;
  // Use a state-preserving move where supported, especially for focused points.
  if (parent.moveBefore && parent.isConnected) parent.moveBefore(node, before);
  else parent.insertBefore(node, before);
}

// Find a gap beside the anchor at the view level. If the gap is inside
// a layer, leave its suffix in place so future appends keep their defaults.
function boundary(anchor) {
  let layer = anchor.parentNode;
  let before = anchor;
  while (layers.has(layer)) {
    if (before !== layer.firstChild) {
      const prefix = shell(layer);
      layer.parentNode.insertBefore(prefix, layer);
      while (layer.firstChild !== before) move(prefix, layer.firstChild, null);
    }
    before = layer;
    layer = layer.parentNode;
  }
  return before;
}

function insert(view, nodes, anchor, after) {
  if (nodes.every(node => node.parentNode === anchor.parentNode)) {
    if (after) nodes.reverse();
    for (const node of nodes) move(anchor.parentNode, node, after ? anchor.nextSibling : anchor);
    return;
  }
  // The last batch can include the former frontmost layer itself. Anchor
  // it at the end, below transient coordinate tooltips, never to a moved node.
  const before = after
    ? Array.from(view.children).find(el => el.getAttribute('part') === 'point-coordinates') ?? null
    : boundary(anchor);
  let last, target;
  for (const node of nodes) {
    const parent = node.parentNode;
    if (parent !== last) {
      // Keep an entire field in a single layer, even with thousands of arrows.
      last = parent;
      const path = [];
      for (let layer = parent; layer !== view; layer = layer.parentNode) path.push(layer);
      target = view;
      for (let i = path.length - 1; i >= 0; i--) {
        const copy = shell(path[i]);
        target.insertBefore(copy, target === view ? before : null);
        target = copy;
      }
    }
    move(target, node, target === view ? before : null);
    prune(parent);
  }
}

function paint(view, order, moving, changed) {
  // Before the first override captions occupy a shared top layer. Keep each
  // caption beside its owner once objects are explicitly interleaved.
  for (const mark of order) {
    const text = captions.get(mark);
    if (text && text !== mark.nextSibling) {
      text.setAttribute('pointer-events', 'none');
      move(mark.parentNode, text, mark.nextSibling);
    }
  }
  if (!changed) return;
  const pending = [];
  let previous;
  for (const mark of order) {
    if (moving.has(mark)) {
      pending.push(mark);
      if (captions.has(mark)) pending.push(captions.get(mark));
    } else {
      if (pending.length) {
        // Either adjacent mark defines the same gap. Prefer a local move.
        const local = previous && pending.every(node => node.parentNode === previous.parentNode);
        insert(view, pending.splice(0), local ? previous : mark, !!local);
      }
      previous = captions.get(mark) ?? mark;
    }
  }
  if (pending.length && previous) insert(view, pending, previous, true);
}

// Operations use current back-to-front order, even for overlapping selections
// or groups created in a different order. One step crosses one unselected mark.
function reordered(items, moving, mode, reference) {
  if (mode === 'forward' || mode === 'backward') {
    const result = items.slice();
    const step = mode === 'forward' ? 1 : -1;
    for (let i = step > 0 ? result.length - 2 : 1; i >= 0 && i < result.length; i -= step) {
      if (moving.has(result[i]) && !moving.has(result[i + step])) {
        [result[i], result[i + step]] = [result[i + step], result[i]];
      }
    }
    return result;
  }
  const block = [], rest = [];
  let index;
  for (const node of items) {
    if (moving.has(node)) block.push(node);
    else {
      if (reference.has(node)) {
        if (mode === 'above') index = rest.length + 1;
        else index ??= rest.length;
      }
      rest.push(node);
    }
  }
  index ??= mode === 'back' ? 0 : rest.length;
  return [...rest.slice(0, index), ...block, ...rest.slice(index)];
}

// Whole views and formulas are grid or flex siblings. Their stacking order
// must never change layout positions, tab order or the legend's attachment.
function siblings(parent) {
  const win = parent.ownerDocument.defaultView;
  return Array.from(parent.children, node => {
    const style = win?.getComputedStyle?.(node) ?? node.style;
    return { node, z: Number(style.zIndex) || 0, order: Number(style.order) || 0 };
  }).sort((a, b) => a.z - b.z || a.order - b.order).map(item => item.node);
}

export function createOrder(s, elements, layoutElement) {
  function change(mode, handles, relative) {
    let parent;
    const moving = new Set(), reference = new Set();
    function include(handle, set) {
      const marks = elements(handle);
      const nodes = marks && drawingOf(marks[0]) ? marks : [layoutElement(handle)];
      for (const node of nodes) {
        const group = drawingOf(node) ?? node.parentNode;
        if (!parent) parent = group;
        if (!group || group !== parent) throw new TypeError('Order objects in the same view or layout.');
        set.add(owners.get(node) ?? node);
      }
    }
    for (const handle of handles) include(handle, moving);
    if (!moving.size) return;
    const placement = mode === 'above' || mode === 'below';
    if (placement) include(relative, reference);
    let root = parent;
    while (root && root !== s.host.shadowRoot) root = root.parentNode;
    if (!root) throw new TypeError('Order objects from this scene.');
    if (placement) {
      for (const node of moving) reference.delete(node);
      if (!reference.size) return;
    }
    const svg = views.has(parent);
    const current = svg ? painted(parent) : siblings(parent);
    const order = reordered(current, moving, mode, reference);
    const changed = order.some((node, i) => node !== current[i]);
    // A final point can still sit below another object's loose caption.
    if (!changed && (!svg || mode === 'forward' || mode === 'backward')) return;
    if (svg) {
      const focus = root.activeElement;
      const restore = focus && parent.contains(focus);
      paint(parent, order, moving, changed);
      if (restore && root.activeElement !== focus) focus.focus({ preventScroll: true });
    } else {
      order.forEach((node, i) => { node.style.zIndex = String(i + 1); });
    }
  }

  return {
    bringToFront(...marks) { change('front', marks); },
    sendToBack(...marks) { change('back', marks); },
    moveForward(...marks) { change('forward', marks); },
    moveBackward(...marks) { change('backward', marks); },
    placeAbove(mark, reference) { change('above', [mark], reference); },
    placeBelow(mark, reference) { change('below', [mark], reference); }
  };
}
