import { setAttribute } from './parts.mjs';
import { finitePoint } from './values.mjs';
import { pointCoordinates } from './coordinates.mjs';
import { lifetime, onDispose } from './lifetime.mjs';

// Every point clamps movement to its own bounds. Home and End use those same
// constraints, including the visible part of a curve and a slider's range.
const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1],
  Home: [-Infinity, 0], End: [Infinity, 0] };
const moveKey = e => !e.altKey && !e.metaKey && !e.ctrlKey && Object.hasOwn(moves, e.key);

function listen(node, type, fn) {
  node.addEventListener(type, fn);
  onDispose(() => node.removeEventListener(type, fn));
}

// A handle can move two sliders, and several handles can share one slider.
// Mirror only direct interactions, never changes from playback or redraws.
const links = new WeakMap();
function feedback(api, node, input) {
  if (links.has(node)) return links.get(node);
  if (!input) return createFeedback(api, node);
  // A control can outlive the first drawing that linked to it. Its own
  // subscriptions are released when the final linked point goes away.
  const scope = lifetime();
  const handle = scope.run(() => createFeedback(api, node, input));
  handle.dispose = scope.dispose;
  return handle;
}

function createFeedback(api, node, input) {
  const peers = new Set();
  let over = false, focused = false, held, linger;
  function update() {
    if (handle.inspect) handle.refresh();
    for (const peer of peers) peer.refresh();
  }
  const handle = {
    peers,
    get level() {
      if (input?.disabled) return 0;
      if (held != null) return 2;
      return over || focused || linger ? 1 : 0;
    },
    refresh() {
      let level = 0;
      for (const peer of peers) level = Math.max(level, peer.level);
      setAttribute(node, 'data-linked', level === 2 ? 'drag' : level === 1 ? '' : null);
      handle.inspect?.(level || handle.level);
    }
  };
  listen(node, 'pointerenter', e => { over = e.pointerType !== 'touch'; update(); });
  listen(node, 'pointerleave', () => { over = false; update(); });
  listen(node, 'focusin', e => { focused = e.target.matches(':focus-visible:not([data-pointer])'); update(); });
  listen(node, 'focusout', () => { focused = false; update(); });
  listen(node, 'keydown', e => {
    if (!input && (!moveKey(e) || node.getAttribute('tabindex') === null)) return;
    focused = true;
    update();
  });
  listen(node, 'pointerdown', e => {
    if (input && e.target !== input && e.target.className !== 'dial' && e.pointerType !== 'touch') return;
    if (linger !== undefined) clearTimeout(linger);
    linger = undefined;
    if (e.button === 0 && held == null) { held = e.pointerId; focused = false; update(); }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    listen(node, type, e => {
      if (held !== e.pointerId) return;
      held = undefined;
      if (type === 'pointercancel') over = false;
      // Give touch users a moment to read the point after lifting a finger.
      if (type === 'pointerup' && e.pointerType === 'touch') {
        linger = setTimeout(() => { linger = undefined; update(); }, 900);
      }
      update();
    });
  }
  api.onConnect(() => () => {
    if (linger !== undefined) clearTimeout(linger);
    held = linger = undefined;
    over = focused = false;
    update();
  });
  links.set(node, handle);
  onDispose(() => {
    links.delete(node);
    if (linger !== undefined) clearTimeout(linger);
    node.removeAttribute('data-linked');
  });
  return handle;
}

// A point and an orbit use different coordinates but own one pointer at a time.
export function onDrag(api, node, start, move) {
  let drag;
  listen(node, 'pointerdown', event => {
    if (event.button !== 0 || drag) return;
    const origin = start(event);
    if (!origin) return;
    event.preventDefault();
    event.stopPropagation();
    node.focus({ preventScroll: true });
    node.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, origin };
    node.style.cursor = 'grabbing';
  });
  listen(node, 'pointermove', event => {
    if (drag && event.pointerId === drag.id) move(event, drag.origin);
  });
  function release() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    node.style.cursor = 'grab';
    if (node.hasPointerCapture(id)) node.releasePointerCapture(id);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    listen(node, type, event => { if (event.pointerId === drag?.id) release(); });
  }
  api.onConnect(() => release);
  onDispose(release);
}

// Preserve the distance from the pointer to the center of the mark. Each plot
// supplies its own inverse projection and its own constraints on movement.
export function dragPoint(api, svg, node, { name, get, unproject, stop, move, nudge, step, stepY = step,
                                           bindings = [], coordinates = true, caption }) {
  let visible;
  node.setAttribute('role', 'slider');
  node.setAttribute('aria-label', name);
  node.setAttribute('aria-keyshortcuts', Object.keys(moves).join(' '));
  node.style.cssText = 'cursor:grab;touch-action:pinch-zoom';
  for (const binding of bindings) {
    if (binding?.input?.type !== 'range') continue;
    const control = binding.input.closest('.control');
    if (!control) continue;
    const point = feedback(api, node);
    const slider = feedback(api, control, binding.input);
    if (point.peers.has(slider)) continue;
    point.peers.add(slider);
    slider.peers.add(point);
    onDispose(() => {
      point.peers.delete(slider);
      slider.peers.delete(point);
      if (slider.peers.size) slider.refresh();
      else slider.dispose();
    });
  }
  function cursor(event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) return unproject(p.x, p.y);
  }
  onDrag(api, node, event => {
    if (!visible) return;
    const p = get(), at = cursor(event);
    if (!at || !finitePoint(p)) return;
    // WebKit may show keyboard focus on an SVG handle focused by a pointer.
    node.setAttribute('data-pointer', '');
    stop?.();
    return [p[0] - at[0], p[1] - at[1]];
  }, (event, [dx, dy]) => {
    const at = cursor(event);
    if (at) api.act(() => move(at[0] + dx, at[1] + dy));
  });
  const clearPointer = () => node.removeAttribute('data-pointer');
  listen(node, 'blur', clearPointer);
  api.onConnect(() => clearPointer);
  listen(node, 'keydown', event => {
    if (!visible || !moveKey(event)) return;
    clearPointer();
    event.preventDefault();
    event.stopPropagation();
    const [dx, dy] = moves[event.key], amount = event.shiftKey ? 10 : 1;
    api.act(() => { stop?.(); nudge(dx * step * amount, dy * stepY * amount); });
  });
  const inspect = coordinates && pointCoordinates(api, svg, node, caption, bindings, feedback(api, node));
  return (p, x, y) => {
    if (visible !== !!p) {
      visible = !!p;
      setAttribute(node, 'tabindex', visible ? 0 : null);
    }
    if (inspect) inspect(p, x, y);
  };
}
