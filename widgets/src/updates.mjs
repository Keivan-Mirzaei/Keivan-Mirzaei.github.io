import { batch, observeInputs } from './signals.mjs';
import { onDispose } from './lifetime.mjs';

// One synchronous scheduler per widget. A draw may update another binding,
// so finish all passes before committing history or publishing a host event.
export function createUpdates(publish) {
  const inputs = observeInputs(() => refresh(true));
  const reactions = new Set();
  const settled = new Set();
  let depth = 0, rendering = false, dirty = false;
  let snapshot;

  function refresh(emit) {
    dirty = true;
    if (depth || rendering) return;
    rendering = true;
    try {
      let passes = 0;
      do {
        if (++passes > 100) {
          throw new Error('MathWidgets could not settle after 100 redraws. Check watch() callbacks for circular updates.');
        }
        dirty = false;
        // New subscriptions run immediately. Take them into account on the
        // next pass and reuse the list while animating a stable scene.
        snapshot ??= [...reactions];
        for (const { draw } of snapshot) draw?.();
        if (!dirty) for (const { draw } of settled) draw?.();
      } while (dirty);
    } finally {
      rendering = false;
    }
    // The outer action determines whether to emit. In particular, updates
    // derived from incoming host.params must never echo back to the host.
    publish(emit);
  }

  function act(fn) {
    depth++;
    try {
      return batch(fn);
    } finally {
      depth--;
      if (!depth) refresh(true);
    }
  }

  function subscribe(list, draw) {
    if (typeof draw !== 'function') throw new TypeError('watch() needs a function.');
    const observer = list === reactions ? inputs.observe(draw) : null;
    const entry = { draw: observer?.run ?? draw };
    list.add(entry);
    snapshot = undefined;
    function remove() {
      entry.draw = undefined;
      observer?.stop();
      snapshot = undefined;
      return list.delete(entry);
    }
    try { entry.draw(); }
    catch (error) {
      remove();
      throw error;
    }
    return onDispose(remove);
  }

  return {
    act, refresh, pause: inputs.pause,
    resume() { if (inputs.resume()) refresh(false); },
    watch: fn => subscribe(reactions, fn),
    afterRender: fn => subscribe(settled, fn)
  };
}
