export function isBinding(value) {
  return value !== null && typeof value === 'object' && 'value' in value;
}

// A binding can itself hold a null, undefined or object value. Unwrap once.
export function read(value) {
  if (typeof value === 'function') return value();
  return isBinding(value) ? value.value : value;
}

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const finitePoint = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);

// Reading a measurement must never give a drag handler permission to write it.
// Inspect the descriptor without evaluating the measurement or testing a write.
export function isWritable(value) {
  if (!isBinding(value)) return false;
  for (let obj = value; obj; obj = Object.getPrototypeOf(obj)) {
    const descriptor = Object.getOwnPropertyDescriptor(obj, 'value');
    if (descriptor) return !!(descriptor.set || descriptor.writable);
  }
  return false;
}

// A vector stores a displacement. Its tail affects the drawing, never its
// length, dot product or image under a linear transformation.
export function pair(source) {
  const p = read(source);
  const array = Array.isArray(p);
  const x = read(array ? p[0] : p?.x), y = read(array ? p[1] : p?.y);
  if ((array && p.length !== 2) || typeof x !== 'number' || typeof y !== 'number') {
    throw new TypeError('Use a vector, a point or two coordinates [x, y].');
  }
  return [x, y];
}

export function createComputed(label = 'geometry points') {
  // Share common ancestors within one nested read. The next top-level read
  // sees fresh inputs, including plain variables and writes within an act().
  let evaluation = 0, depth = 0;
  function computed(get) {
    let seen, value, evaluating = false;
    return () => {
      if (!depth) evaluation++;
      if (seen === evaluation) return value;
      if (evaluating) throw new Error('Circular dependency between ' + label + '.');
      evaluating = true;
      depth++;
      try {
        value = get();
        seen = evaluation;
        return value;
      } finally {
        depth--;
        evaluating = false;
      }
    };
  }
  return computed;
}
