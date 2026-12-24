// Construction is synchronous. Record only resources created for this drawing,
// including any added later by view.draggable() or a visibility effect.
let current;

export function onDispose(cleanup) {
  current?.add(cleanup);
  return cleanup;
}

export function lifetime() {
  const cleanups = new Set();
  let disposed = false;
  return {
    run(fn) {
      if (disposed) throw new Error('This representation has been detached.');
      const previous = current;
      current = cleanups;
      try { return fn(); }
      finally { current = previous; }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const errors = [];
      for (const cleanup of [...cleanups].reverse()) {
        try { cleanup(); } catch (error) { errors.push(error); }
      }
      cleanups.clear();
      if (errors.length) throw new AggregateError(errors, 'Could not release all drawing resources.');
    }
  };
}
