// A state belongs to its author. Any number of connected observers can read it.
// Queue one invalidation per observer, even when a point changes both coordinates.
let reading, depth = 0, flushing = false;
const pending = new Set();

function flush() {
  if (flushing || depth) return;
  flushing = true;
  const errors = [];
  try {
    let passes = 0;
    while (pending.size) {
      if (++passes > 100) throw new Error('Circular updates between mathematical objects.');
      const jobs = [...pending];
      pending.clear();
      for (const update of jobs) {
        try { update(); } catch (error) { errors.push(error); }
      }
    }
  } finally {
    pending.clear();
    flushing = false;
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Multiple observers failed to update.');
}

export function batch(fn) {
  depth++;
  try { return fn(); }
  finally { depth--; flush(); }
}

const states = new WeakMap();
export const isState = source => states.has(source);

// An animation can temporarily write a shared input. A manual change or a
// new animation in another scene interrupts it before the next frame.
export function claimWriter(source, interrupt) {
  return states.get(source)?.(interrupt);
}

export function state(value) {
  const readers = new Set();
  let writer;
  function update(next) {
    if (Object.is(value, next)) return;
    value = next;
    for (const entry of readers) pending.add(entry.update);
    flush();
  }
  const source = {
    get value() {
      reading?.(readers);
      return value;
    },
    set value(next) {
      writer?.();
      update(next);
    }
  };
  states.set(source, interrupt => {
    writer?.();
    writer = interrupt;
    return {
      set value(next) { update(next); },
      release() { if (writer === interrupt) writer = undefined; }
    };
  });
  return source;
}

// Track actual reads so a scene drawing only a derived object observes all
// its current inputs, even when a callback switches branches.
export function observeInputs(update) {
  const observers = new Set();
  let paused = false;
  function observe(draw) {
    const entry = { update };
    let sources, old, stopped = false;
    function collect(source) {
      if (stopped) return;
      sources ??= new Set();
      if (sources.has(source)) return;
      sources.add(source);
      if (!paused) source.add(entry);
      old?.delete(source);
    }
    function unlink() {
      if (sources) for (const source of sources) source.delete(entry);
    }
    entry.unlink = unlink;
    function run() {
      const previous = reading;
      old = sources;
      sources = undefined;
      reading = collect;
      try { draw(); }
      finally {
        reading = previous;
        if (old) for (const source of old) source.delete(entry);
        old = undefined;
        if (sources && !stopped) observers.add(entry);
        else observers.delete(entry);
      }
    }
    function stop() {
      stopped = true;
      unlink();
      observers.delete(entry);
    }
    return { run, stop };
  }
  return {
    observe,
    pause() {
      paused = true;
      pending.delete(update);
      for (const entry of observers) entry.unlink();
    },
    resume() {
      const redraw = paused && observers.size > 0;
      paused = false;
      return redraw;
    }
  };
}
