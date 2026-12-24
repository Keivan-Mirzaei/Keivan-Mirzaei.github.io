import { styleable } from './parts.mjs';

// Keep individual SVG marks out of layouts. A complete SVG is a view.
const marks = new WeakSet();
export const isMark = object => marks.has(object);

// This handle is private to the scene. Drawing an object never adds DOM
// properties, styles or rendering methods to the mathematical object.
export function present(handle, element, target = element) {
  if (element.localName !== 'svg') marks.add(element);
  Object.defineProperty(handle, 'element', { value: element });
  return styleable(handle, target);
}
