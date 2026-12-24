// Reactions may depend on any scene value. Keep live text nodes and ARIA
// attributes intact when their rendered values haven't changed.
export function setText(node, value) {
  const text = String(value ?? '');
  if (node.textContent !== text) node.textContent = text;
  return text;
}

export function setAttribute(node, name, value) {
  const text = value == null ? null : String(value);
  if (node.getAttribute(name) === text) return;
  if (text === null) node.removeAttribute(name);
  else node.setAttribute(name, text);
}

export function setDisabled(button, disabled) {
  if (button.disabled !== disabled) button.disabled = disabled;
}

// Only literal coordinates are fixed. Never evaluate a live position to style it.
export function pointStyle({ radius, color }, source, draggable = false) {
  const fixed = Array.isArray(source) && source.every(Number.isFinite);
  return {
    r: radius ?? (draggable ? 6.5 : fixed ? 4.25 : 5.5),
    fill: color ?? (draggable ? 'var(--widget-point)' : fixed ? 'var(--geometry-ink)' : 'var(--geometry-accent)'),
    stroke: 'var(--geometry-paper)', 'stroke-width': 1.7, 'paint-order': 'stroke'
  };
}

// Keep a legend's line sample in sync with .class() calls before or after
// the second labeled curve makes the legend visible.
const samples = new WeakMap();
const styled = new WeakMap();
const colorUpdates = new WeakMap();
export const onColor = (handle, update) => colorUpdates.set(handle, update);
export const styleTargets = handle => styled.get(handle) ?? [];
export function shareParts(curve, sample) {
  samples.set(curve, sample);
  setAttribute(sample, 'part', curve.getAttribute('part'));
  return () => samples.delete(curve);
}

export function validateParts(names) {
  if (!names.length || names.some(name => typeof name !== 'string' || !/^[a-z_][\w-]*$/i.test(name))) {
    throw new TypeError("Use .class('primary') or .class('primary', 'large') with simple names, without a dot.");
  }
}

// A public name is a shadow part, independent of the library's internal
// classes. Keep the original handle so dragging, bindings and layouts compose.
export function styleable(handle, target = handle) {
  if ('class' in handle) return handle;
  const targets = Array.isArray(target) ? target : [target];
  styled.set(handle, targets);
  Object.defineProperty(handle, 'class', {
    value(...names) {
      validateParts(names);
      for (const element of targets) {
        const parts = (element.getAttribute('part') ?? '').match(/\S+/g) ?? [];
        const next = new Set([...parts, ...names]);
        const value = [...next].join(' ');
        setAttribute(element, 'part', value);
        if (samples.has(element)) setAttribute(samples.get(element), 'part', value);
      }
      return handle;
    }
  });
  return handle;
}

// A view can style a compound mark without exposing the renderer's child order.
export function recolor(handle, color) {
  colorUpdates.get(handle)?.(color);
  for (const element of styleTargets(handle)) {
    const part = element.getAttribute('part')?.split(' ')[0];
    if (part === 'integral' || part === 'rectangles') setAttribute(element, 'fill', color);
    if (element.getAttribute('stroke') != null && !['dot', 'point'].includes(part) && element.localName !== 'text') {
      setAttribute(element, 'stroke', color);
      if (samples.has(element)) setAttribute(samples.get(element), 'stroke', color);
    } else if (element.getAttribute('fill') != null) setAttribute(element, 'fill', color);
    else element.style.color = color;
  }
}

export function dash(handle, pattern) {
  for (const element of styleTargets(handle)) {
    if (element.getAttribute('stroke') == null) continue;
    const dash = pattern === true ? '5 5' : pattern || null;
    setAttribute(element, 'stroke-dasharray', dash);
    if (samples.has(element)) setAttribute(samples.get(element), 'stroke-dasharray', dash);
  }
}
