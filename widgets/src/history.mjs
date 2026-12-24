import { setDisabled, styleable } from './parts.mjs';

// Record a gesture or button as a single edit. Using the target means two
// simultaneous tweens can be undone immediately and redone to their exact ends.
export function createHistory(w, motion, afterRender) {
  const tracked = [];
  const callbacks = new Set();
  const past = [];
  const future = [];
  let initial, current, limit, refreshButtons;
  let gesture, lastPlayback;
  let initialized = false;
  let restoring = false;
  const read = () => tracked.map(binding => binding.target);
  const same = (a, b) => a.every((value, i) => Object.is(value, b[i]));

  function remember() {
    if (!initial || restoring) return;
    // Most animation frames have the same targets. Allocate a snapshot only
    // for a change, and group playback frames only when one value changed.
    let next, playback;
    for (let i = 0; i < tracked.length; i++) {
      const value = tracked[i].target;
      if (Object.is(value, current[i])) continue;
      playback = next ? null : tracked[i].playback;
      next ??= current.slice();
      next[i] = value;
    }
    if (!next) return;
    if (!gesture?.recorded && !(playback && playback === lastPlayback)) {
      past.push(current);
      if (past.length > limit) past.shift();
      if (gesture) gesture.recorded = true;
    }
    lastPlayback = playback;
    current = next;
    future.length = 0;
  }

  function restore(values, action) {
    gesture = lastPlayback = null;
    restoring = true;
    try {
      w.act(() => {
        motion.stop();
        current = values;
        tracked.forEach((binding, i) => { binding.value = current[i]; });
        for (const callback of callbacks) callback(action);
      });
    } finally {
      restoring = false;
    }
  }

  // Custom controls can read these flags in a watcher, before the final
  // snapshot for this edit is recorded.
  function pending() {
    return !!initial && !restoring && tracked.some((binding, i) => !Object.is(binding.target, current[i]));
  }

  const history = {
    get canUndo() { return past.length > 0 || pending(); },
    get canRedo() { return future.length > 0 && !pending(); },
    undo() {
      if (!past.length) return;
      future.push(current);
      restore(past.pop(), 'undo');
    },
    redo() {
      if (!future.length) return;
      past.push(current);
      restore(future.pop(), 'redo');
    },
    reset() {
      if (!initial) return;
      if (!same(initial, current)) {
        past.push(current);
        if (past.length > limit) past.shift();
        future.length = 0;
      }
      restore(initial, 'reset');
    }
  };

  // Removing a coordinate can turn an edit into a no-op. Compare each
  // neighbor to the next undo/redo target, starting at the current state.
  function prune(stack) {
    let previous = current;
    for (let i = stack.length - 1; i >= 0; i--) {
      if (same(previous, stack[i])) stack.splice(i, 1);
      else previous = stack[i];
    }
  }

  function enable({ limit: capacity = 60, controls = true } = {}) {
    if (limit) return history;
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('History needs a positive integer limit.');
    limit = capacity;
    // A watcher can derive more state from an edit. Record only the settled
    // targets, independently of where history() appears during setup.
    afterRender(remember);
    if (controls) {
      const [undo, redo, reset] = ['Undo', 'Redo', 'Reset'].map(label => {
        const action = label.toLowerCase();
        const button = w.button(label, history[action]).class(action);
        button.setAttribute('title', label);
        return button;
      });
      const actions = w.host.ownerDocument.createElement('div');
      actions.setAttribute('part', 'history');
      Object.defineProperty(history, 'element', { value: actions });
      styleable(history, actions);
      actions.setAttribute('role', 'group');
      actions.setAttribute('aria-label', 'History');
      undo.parentNode.append(actions);
      actions.append(undo, redo, reset);
      refreshButtons = () => {
        // Keep keyboard focus in the group when the last edit changes sides.
        const focused = w.host.shadowRoot.activeElement;
        setDisabled(undo, !past.length);
        setDisabled(redo, !future.length);
        if (focused === undo && undo.disabled) redo.focus({ preventScroll: true });
        if (focused === redo && redo.disabled) undo.focus({ preventScroll: true });
      };
      afterRender(refreshButtons);
    }
    if (initialized) startTracking();
    return history;
  }

  function startTracking() {
    current = initial = read();
    const root = w.host.shadowRoot;
    function start(event) {
      if (event.isPrimary !== false) gesture = { id: event.pointerId, recorded: false };
    }
    function end(event) {
      if (gesture?.id === event.pointerId) gesture = null;
    }
    w.onConnect(() => {
      const doc = w.host.ownerDocument;
      root.addEventListener('pointerdown', start, true);
      doc.addEventListener('pointerup', end, true);
      doc.addEventListener('pointercancel', end, true);
      return () => {
        root.removeEventListener('pointerdown', start, true);
        doc.removeEventListener('pointerup', end, true);
        doc.removeEventListener('pointercancel', end, true);
        gesture = null;
      };
    });
  }

  return {
    enable,
    ready() {
      initialized = true;
      if (limit) startTracking();
    },
    track(binding) {
      tracked.push(binding);
      // A scene may add an object after awaiting a move. Older snapshots
      // must still have a valid starting value for its new coordinates.
      if (initial) {
        for (const values of new Set([initial, current, ...past, ...future])) values.push(binding.target);
      }
      return () => {
        const index = tracked.indexOf(binding);
        if (index < 0) return;
        tracked.splice(index, 1);
        if (!initial) return;
        for (const values of new Set([initial, current, ...past, ...future])) values.splice(index, 1);
        prune(past);
        prune(future);
        refreshButtons?.();
      };
    },
    onRestore(fn) { callbacks.add(fn); return () => callbacks.delete(fn); }
  };
}
