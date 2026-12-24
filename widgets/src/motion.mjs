import { claimWriter } from './signals.mjs';

const easing = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  easeIn: t => t * t,
  easeOut: t => t * (2 - t)
};
const waitTime = Symbol('waitTime');
const edits = new WeakMap();

// A native edit bypasses the binding setter. Let the control publish the
// interruption and the new input value together, in its normal redraw.
export function interruptInput(input) {
  return edits.get(input)?.() ?? false;
}

function milliseconds(n) {
  if (!Number.isFinite(n) || n < 0) throw new RangeError('Use a nonnegative number of milliseconds.');
  return n;
}
function checkTiming({ duration, ease, delay }) {
  milliseconds(duration);
  milliseconds(delay);
  if (!Object.hasOwn(easing, ease)) throw new TypeError('Use linear, smooth, easeIn or easeOut easing.');
}

// Both playback controls and scene moves follow the page and its current slide.
export function isHidden(host) {
  if (host.ownerDocument.hidden || !host.isConnected || host.closest('[hidden], [aria-hidden="true"]')) return true;
  const slide = host.closest('.reveal section');
  return !!slide?.closest('.reveal.ready') && !slide.classList.contains('present');
}

export function onHidden(host, stop) {
  const doc = host.ownerDocument, deck = host.closest('.reveal');
  const check = () => { if (isHidden(host)) stop(); };
  doc.addEventListener('visibilitychange', check);
  deck?.addEventListener('slidechanged', check);
  return () => {
    doc.removeEventListener('visibilitychange', check);
    deck?.removeEventListener('slidechanged', check);
    stop();
  };
}

// Every animated value has one writer. Direct input takes ownership at the
// displayed value, so a scheduled frame can never snap a dragged point back.
export function createMotion(w) {
  const doc = w.host.ownerDocument;
  const win = doc.defaultView;
  const jobs = new Map();
  const bindings = new WeakSet();
  const players = new Set();
  let frame = null;
  let sequenceRun = null;

  function instant() {
    return !win || isHidden(w.host) || win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  function cancel(binding) {
    const job = jobs.get(binding);
    if (!job) return;
    jobs.delete(binding);
    job.writer?.release();
    job.resolve(false);
    if (!jobs.size && frame !== null) {
      win.cancelAnimationFrame(frame);
      frame = null;
    }
  }

  function cancelAll() {
    sequenceRun = null;
    for (const binding of jobs.keys()) cancel(binding);
  }

  // A failed redraw must not strand the frame clock or its promises. A job
  // leaves the map before the final render (so .playing is up to date), but
  // only reports success once that render has actually completed.
  function update(fn, completed) {
    let success = false;
    try {
      const result = w.act(fn);
      success = true;
      return result;
    } finally {
      if (!success) cancelAll();
      if (completed) for (const job of completed) job.resolve(success);
    }
  }

  // A manual edit to an object used in a sequence takes ownership of it,
  // including during a pause before the next move.
  function interrupt(binding) {
    if (sequenceRun?.bindings.has(binding)) cancelSequence();
    else cancel(binding);
  }

  function bind(source, options = {}) {
    const { min = source.min, max = source.max, step = source.step } = options;
    function clamp(n) {
      if (typeof n !== 'number') return n;
      return Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    }
    const binding = {
      min, max, step, input: source.input, element: source.element,
      get value() { return source.value; },
      set value(next) {
        if (!jobs.has(binding) && !sequenceRun?.bindings.has(binding)) {
          source.value = clamp(next);
          return;
        }
        update(() => {
          interrupt(binding);
          source.value = clamp(next);
        });
      },
      get target() { return jobs.get(binding)?.end ?? source.value; },
      get playback() { return source.playback; },
      get playing() { return jobs.has(binding) || Boolean(source.playing); },
      stop() {
        source.stop?.();
        if (jobs.has(binding) || sequenceRun?.bindings.has(binding)) update(() => interrupt(binding));
      },
      by(delta, timing) {
        if (!Number.isFinite(delta)) throw new RangeError('Use a finite displacement.');
        return () => binding.to(source.value + delta, timing);
      },
      to(value, { duration = 450, ease = 'smooth', delay = 0 } = {}) {
        if (![source.value, value].every(Number.isFinite)) {
          throw new RangeError('Animate finite numbers.');
        }
        checkTiming({ duration, ease, delay });
        let end = clamp(value);
        if (source.input && step !== 'any') {
          // Use the browser's range rounding before history records the target.
          const range = source.input.cloneNode();
          range.value = end;
          end = range.valueAsNumber;
        }
        return { binding, source, end, duration, ease, delay };
      }
    };
    if (source.input) {
      edits.set(source.input, () => {
        if (!jobs.has(binding) && !sequenceRun?.bindings.has(binding)) return false;
        interrupt(binding);
        return true;
      });
      // Grabbing the handle pauses it even before the first value change.
      // Keyboard navigation (e.g. Tab) leaves it running until an edit.
      source.input.addEventListener('pointerdown', binding.stop, { capture: true });
    }
    source.playButton?.addEventListener('click', () => {
      if (jobs.has(binding) || sequenceRun?.bindings.has(binding)) binding.stop();
    }, { capture: true });
    if (source.stop) players.add(source);
    bindings.add(binding);
    return binding;
  }

  let watching = false;
  function schedule() {
    if (!jobs.size || frame !== null) return;
    if (!watching) {
      w.onConnect(() => onHidden(w.host, finish));
      watching = true;
    }
    frame = win.requestAnimationFrame(tick);
  }

  function due(now) {
    for (const job of jobs.values()) if (now >= job.time) return true;
    return false;
  }

  function tick(now) {
    frame = null;
    // A hidden ancestor may have changed without a visibilitychange or
    // slidechanged event. Stop its clock even in the middle of a delay.
    if (isHidden(w.host)) return finish();
    // A delay or a pause should not emit a stream of unchanged input events.
    if (!due(now)) return schedule();
    const completed = [];
    update(() => {
      for (const [binding, job] of jobs) {
        if (now < job.time) continue;
        if (now >= job.time + job.duration) {
          jobs.delete(binding);
          job.writer?.release();
          completed.push(job);
          if (job.source) job.source.value = job.end;
        } else {
          const progress = easing[job.ease]((now - job.time) / job.duration);
          const delta = job.end - job.start;
          (job.writer ?? job.source).value = job.sample ? job.sample(progress)
            : Number.isFinite(delta) ? job.start + delta * progress
            : job.start * (1 - progress) + job.end * progress;
        }
      }
    }, completed);
    schedule();
  }

  // Resolve relative transformations only when their step actually starts.
  // Nested arrays let a point, group or label act as a single staggered move.
  function expand(move) {
    if (typeof move === 'function') return expand(move());
    return Array.isArray(move) ? move.flatMap(expand) : [move];
  }

  function start(moves, run, beforeStart, skip = false) {
    const last = moves.at(-1);
    const shared = last && !Array.isArray(last) && !last.binding && typeof last === 'object' ? moves.pop() : {};
    if (Reflect.ownKeys(shared).some(key => !['duration', 'ease', 'delay', 'stagger'].includes(key))) {
      throw new TypeError('Expected a move or timing options. Use s.wait() inside s.sequence().');
    }
    const stagger = milliseconds(shared.stagger ?? 0);
    // Keep the coordinates of one logical move together when staggering.
    const plans = moves.flatMap((move, index) => expand(move).map(plan => {
      if (!bindings.has(plan?.binding)) throw new TypeError('Expected a move from this scene.');
      const timing = {
        duration: shared.duration ?? plan.duration,
        ease: shared.ease ?? plan.ease,
        delay: (shared.delay ?? plan.delay) + index * stagger
      };
      checkTiming(timing);
      return { ...plan, ...timing };
    }));
    const distinct = new Set(plans.map(plan => plan?.binding));
    if (!plans.length || distinct.size !== plans.length) {
      throw new TypeError('Pass one .to() per animated value from this scene.');
    }
    const immediate = skip || instant();
    const time = win?.performance.now();
    beforeStart?.(distinct);
    const finished = update(() => plans.map(plan => {
      const { binding, source, end, duration, delay } = plan;
      if (run) {
        source.stop?.();
        cancel(binding);
        run.bindings.add(binding);
      } else binding.stop();
      const from = plan.prepare?.();
      if (from !== undefined) source.value = from;
      const start = source.value;
      // A full rotation can begin and end at the same coordinates.
      if (immediate || (!duration && !delay) || (start === end && !plan.sample)) {
        source.value = end;
        return true;
      }
      return new Promise(resolve => {
        const writer = claimWriter(source, () => interrupt(binding));
        jobs.set(binding, { ...plan, time: time + delay, start, resolve, run, writer });
      });
    }));
    schedule();
    return Promise.all(finished).then(results => results.every(Boolean));
  }

  function wait(duration) { return { [waitTime]: milliseconds(duration) }; }

  function pause(run, duration) {
    if (!duration || instant()) return true;
    // The run itself is the unique key for its pause on the same frame clock.
    return new Promise(resolve => {
      jobs.set(run, { run, duration: 0, time: win.performance.now() + duration, resolve });
      schedule();
    });
  }

  function cancelSequence() {
    if (!sequenceRun) return;
    for (const [binding, job] of jobs) {
      if (job.run === sequenceRun) cancel(binding);
    }
    sequenceRun = null;
  }

  async function sequence(...steps) {
    const run = { bindings: new Set() };
    update(() => {
      cancelSequence();
      sequenceRun = run;
    });
    try {
      for (const step of steps) {
        if (sequenceRun !== run) return false;
        const move = typeof step === 'function' ? step() : step;
        const played = move?.[waitTime] !== undefined ? pause(run, move[waitTime])
          : start(Array.isArray(move) ? [...move] : [move], run);
        if (!await played || sequenceRun !== run) return false;
      }
      return true;
    } finally {
      if (sequenceRun === run) update(cancelSequence);
    }
  }

  function stop() {
    update(() => {
      cancelAll();
      for (const player of players) player.stop();
    });
  }

  // A remounted scene should reopen at the end of its current move.
  function finish() {
    if (!jobs.size && !sequenceRun) return;
    update(() => {
      sequenceRun = null;
      for (const [binding, job] of jobs) {
        cancel(binding);
        if (job.source) job.source.value = job.end;
      }
    });
  }

  // Expire plans already prepared for a drawing that has since detached.
  function release(binding) {
    bindings.delete(binding);
    binding.stop();
  }

  return { bind, release, play: (...moves) => start(moves, null), sequence, wait, stop,
    playStep: (moves, capture, skip) => start([...moves], null, capture, skip),
    get playing() { return jobs.size > 0 || sequenceRun !== null; } };
}
