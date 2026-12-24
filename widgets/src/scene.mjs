import { createAttachments } from './attachments.mjs';
import { onDispose } from './lifetime.mjs';
import { isState } from './signals.mjs';
import { registerWidget } from './core.mjs';
import { createGeometry } from './geometry.mjs';
import { createPlot } from './plot.mjs';
import { createMotion } from './motion.mjs';
import { createHistory } from './history.mjs';
import { createObjects } from './objects.mjs';
import { createOrder } from './order.mjs';
import { createEffects } from './effects.mjs';
import { createMath } from './math.mjs';
import { createSpace } from './space.mjs';
import { createSteps } from './steps.mjs';
import { styleable } from './parts.mjs';
import { clamp } from './values.mjs';

// Scenes are widgets. They keep the same element, controls, plots, public
// value and lifecycle, with one animation clock and undo stack per instance.
export function scene(tag, setup) {
  if (typeof setup !== 'function') throw new TypeError('scene() needs a setup function.');
  return registerWidget(tag, (w, afterRender, api) => {
    const motion = createMotion(w);
    const history = createHistory(w, motion, afterRender);
    function bind(source, options, tracked) {
      const binding = motion.bind(source, options);
      if (options?.history ?? tracked) onDispose(history.track(binding));
      onDispose(() => motion.release(binding));
      return source.element ? styleable(binding, source.element) : binding;
    }
    // A shared coordinate has one animation channel and history entry here.
    // Other scenes get their own clocks while reading the same source.
    const inputs = new WeakMap();
    function bindInput(source) {
      if (!isState(source)) return source;
      let entry = inputs.get(source);
      if (!entry) {
        const binding = motion.bind(source);
        entry = { binding, release: history.track(binding), count: 0 };
        inputs.set(source, entry);
      }
      entry.count++;
      onDispose(() => {
        if (--entry.count) return;
        inputs.delete(source);
        motion.release(entry.binding);
        entry.release();
      });
      return entry.binding;
    }
    const s = Object.create(w);
    let geometry;
    const diagram = () => geometry ??= createGeometry(s);
    const extras = new WeakMap(), targets = new WeakMap();
    const elements = mark => extras.get(mark) ?? geometry?.elements(mark);
    function register(handle, nodes, renderer) {
      extras.set(handle, nodes);
      if (renderer) targets.set(handle, renderer);
      return handle;
    }
    api.register = register;
    const { bounds, axes, attach, viewOf, detach, unwrap, own } =
      createAttachments(s, diagram, { elements, bindInput, register, targets });
    const typeset = createMath(w);
    const objects = createObjects(s, item => extras.get(unwrap(item))?.[0]);
    const effects = createEffects(s, model => elements(unwrap(model)), own);
    const order = createOrder(s, model => elements(unwrap(model)), objects.layoutElement);
    let story, ready = false;
    function steps() {
      if (!story) {
        story = createSteps(s, motion);
        if (ready) story.ready();
      }
      return story;
    }
    // Queue opening moves until the initial history snapshot is complete.
    const start = (action, args) => {
      if (story?.defining) throw new TypeError('Return a move from s.step(). The step plays it for you.');
      return ready ? action(...args) : Promise.resolve().then(() => action(...args));
    };
    Object.assign(s, {
      bounds, axes, attach, viewOf, detach,
      label(...args) { return diagram().label(...args); },
      plot(options) { return createPlot(api, options); },
      ...createSpace(s, register),
      ...effects,
      ...order,
      step(...args) { return steps().add(...args); },
      math(...args) {
        const formula = typeset(...args);
        register(formula, [formula]);
        return formula;
      },
      state(initial, options = {}) {
        const { min = -Infinity, max = Infinity, step } = options;
        if (typeof min !== 'number' || typeof max !== 'number' || !(min <= max) ||
            min === Infinity || max === -Infinity) {
          throw new RangeError('State bounds must be numbers with min <= max.');
        }
        if (step !== undefined && step !== 'any' && !(Number.isFinite(step) && step > 0)) {
          throw new RangeError('A state step must be positive or "any".');
        }
        // History must be able to restore exactly the initial snapshot.
        if (typeof initial === 'number') initial = clamp(initial, min, max);
        return bind(w.state(initial), options, true);
      },
      slider(label, options) { return bind(w.slider(label, options), options, false); },
      play(...args) {
        if (typeof args[0] === 'string') return bind(w.play(...args), args[1], false);
        return start(motion.play, args);
      },
      sequence(...steps) { return start(motion.sequence, steps); },
      wait: motion.wait,
      stop: motion.stop,
      history: history.enable,
      onRestore: history.onRestore,
      group(...items) {
        // Axes belong to the geometry but expose the whole SVG for layouts.
        const marks = items.map(unwrap);
        return marks.some(item => geometry?.owns(item)) ? geometry.group(items, marks) : objects.group(...items);
      },
      row: objects.row,
      column: objects.column,
      grid(...args) { return typeof args[0] === 'number' ? objects.grid(...args) : w.grid(...args); },
      select(...args) { return typeof args[0] === 'string' ? w.select(...args) : objects.select(...args); }
    });
    Object.defineProperties(s, {
      playing: { get: () => motion.playing },
      steps: { enumerable: true, get: () => steps().controls }
    });

    setup(s);
    story?.ready();
    history.ready();
    ready = true;
  });
}
