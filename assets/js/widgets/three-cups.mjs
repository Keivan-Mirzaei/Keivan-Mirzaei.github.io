import { initializeThreeCups } from '../../../widgets/authoring/three-cups-controller.mjs';

export { initializeThreeCups };

export function mount(root) {
  const cleanups = [];
  root.querySelectorAll('[data-three-cups]').forEach(widget => initializeThreeCups(widget));
  return () => cleanups.forEach(cleanup => cleanup());
}
