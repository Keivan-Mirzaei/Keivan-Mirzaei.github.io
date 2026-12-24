import { onDispose } from './lifetime.mjs';
import { createTheme } from './themes.mjs';
import { presentChoices } from './choices.mjs';
import { createGrid } from './grid.mjs';
import { createLayout } from './layout.mjs';
import { labelText } from './math.mjs';
import { interruptInput, isHidden, onHidden } from './motion.mjs';
import { createUpdates } from './updates.mjs';
import { setAttribute, setDisabled, setText, styleable } from './parts.mjs';
import { isBinding, read } from './values.mjs';

// Keep the native range for its keyboard, step and accessibility behavior.
// The dial measures a turn counterclockwise from the positive x-axis.
function attachDial(face, input, watch) {
  const min = Number(input.min), span = Number(input.max) - min;
  watch(() => {
    const turn = (input.valueAsNumber - min) / span;
    face.style.setProperty('--dial-angle', -turn + 'turn');
  });

  function turn(event) {
    const rect = face.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = rect.top + rect.height / 2 - event.clientY;
    if (Math.hypot(x, y) < rect.width * .12) return;
    const fraction = Math.atan2(y, x) / (2 * Math.PI);
    const previous = input.value;
    input.value = min + span * (fraction < 0 ? fraction + 1 : fraction);
    // Grabbing the current position should also pause playback.
    if (input.value !== previous || event.type === 'pointerdown') {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  face.addEventListener('pointerdown', event => {
    if (input.disabled || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    input.focus({ preventScroll: true });
    face.setPointerCapture(event.pointerId);
    turn(event);
  });
  face.addEventListener('pointermove', event => {
    if (!input.disabled && event.isPrimary && face.hasPointerCapture(event.pointerId)) turn(event);
  });
}

const playbackPaths = {
  Play: 'M8 5l11 7-11 7z',
  Pause: 'M6.5 5h2v14h-2z M15.5 5h2v14h-2z',
  Replay: 'M4 4v6h6M4 10a8.5 8.5 0 1 1 2 8'
};

function playbackIcon(button) {
  const doc = button.ownerDocument;
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = doc.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(path);
  button.class('play-button').append(svg);
  return path;
}

function createWidgetInstance(host, setup) {
  const doc = host.ownerDocument;
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  const appearance = createTheme(host, style);
  shadow.append(style);

  function part(tag, name, parent, text) {
    const node = doc.createElement(tag);
    node.className = name;
    node.setAttribute('part', name);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  const frame = part('div', 'widget', shadow);
  const views = styleable(part('div', 'views', frame));
  const results = styleable(part('div', 'results', frame));
  const controls = styleable(part('div', 'controls', frame));
  const placement = createLayout(frame, views, controls, results);
  const { act, watch, refresh, afterRender, pause, resume } = createUpdates(publish);
  const hooks = new Set();
  let initialized = false;
  let connected = false;
  let exposed;
  let readingsChanged = false;
  let settle;

  function endReadingChange() {
    results.removeAttribute('data-changing');
    settle = undefined;
  }

  function publish(emit) {
    // All readouts share one highlight, even when a single drag changes several.
    if (readingsChanged) {
      readingsChanged = false;
      if (settle === undefined) results.setAttribute('data-changing', '');
      else clearTimeout(settle);
      settle = setTimeout(endReadingChange, 170);
    }
    if (emit && initialized) host.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  function stopHook(hook) {
    const stop = hook.stop;
    hook.stop = undefined;
    if (typeof stop === 'function') stop();
  }

  // Give every observer its lifecycle callback even if an unrelated one fails.
  function runHooks(starting) {
    const errors = [];
    for (const hook of [...hooks]) {
      if (connected !== starting || !hooks.has(hook)) continue;
      try {
        if (starting) hook.stop = hook.start();
        else stopHook(hook);
      } catch (error) { errors.push(error); }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length) throw new AggregateError(errors, 'Multiple widget lifecycle callbacks failed.');
  }

  function onConnect(start) {
    if (typeof start !== 'function') throw new TypeError('onConnect() needs a function.');
    const hook = { start, stop: undefined };
    hooks.add(hook);
    if (connected) {
      try { hook.stop = start(); }
      catch (error) {
        hooks.delete(hook);
        throw error;
      }
    }
    return onDispose(() => {
      hooks.delete(hook);
      stopHook(hook);
    });
  }

  // Keep companion controls in sync when an author sets .input.disabled
  // directly, without waiting for a value change to redraw the widget.
  function onDisabled(input, disable) {
    onConnect(() => {
      const Observer = doc.defaultView?.MutationObserver;
      const sync = () => disable(Boolean(input.disabled));
      sync();
      if (!Observer) return;
      const observer = new Observer(sync);
      observer.observe(input, { attributes: true, attributeFilter: ['disabled'] });
      return () => observer.disconnect();
    });
  }

  function state(initial) {
    let value = initial;
    return {
      get value() { return value; },
      set value(next) {
        if (Object.is(next, value)) return;
        value = next;
        refresh(true);
      }
    };
  }

  // The range owns the value, including native step snapping. Keep partial
  // number edits local so typing a decimal doesn't replace the user's draft.
  function numberEditor(row, range, label, { end, stepper }) {
    const min = Number(range.min);
    const step = range.step === 'any' ? .01 : Number(range.step);
    let draft, original;
    function write(n, typing = false) {
      if (!Number.isFinite(n) || range.disabled) return;
      const old = range.valueAsNumber;
      range.value = Math.max(min, Math.min(end, n));
      draft = typing ? range.valueAsNumber : undefined;
      if (range.valueAsNumber !== old) {
        // Send edits through the same motion and notification path as a drag.
        act(() => range.dispatchEvent(new Event('input', { bubbles: true })));
      } else if (!typing) refresh(false);
    }
    function nudge(direction) {
      const next = range.valueAsNumber + direction * step;
      write(range.step === 'any' ? Number(next.toPrecision(14)) : next);
    }
    function button(direction, name, text) {
      const button = part('button', name, row, text);
      button.type = 'button';
      button.setAttribute('aria-label', (direction < 0 ? 'Decrease ' : 'Increase ') + label);
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') !== 'true') nudge(direction);
      });
      return button;
    }
    const less = stepper && button(-1, 'decrease', '−');
    const field = part('input', 'number', row);
    const more = stepper && button(1, 'increase', '+');
    onDisabled(range, disabled => {
      setDisabled(field, disabled);
      if (stepper) {
        setDisabled(less, disabled);
        setDisabled(more, disabled);
      }
    });
    field.type = 'number';
    // Some mobile decimal keyboards omit the minus key.
    field.inputMode = min < 0 ? 'text' : 'decimal';
    field.min = min;
    field.max = end;
    field.step = range.step;
    field.setAttribute('aria-label', label + ' value');
    field.addEventListener('focus', () => {
      original = range.valueAsNumber;
      field.select();
    });
    field.addEventListener('input', event => {
      event.stopPropagation();
      draft = range.valueAsNumber;
      const n = field.valueAsNumber;
      if (field.value !== '' && n >= min && n <= end) write(n, true);
    });
    function commit() {
      if (draft === undefined) return;
      draft = undefined;
      if (field.value === '') refresh(false);
      else write(field.valueAsNumber);
    }
    field.addEventListener('change', commit);
    field.addEventListener('blur', commit);
    field.addEventListener('keydown', event => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        nudge((event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1));
      } else if (event.key === 'Enter' || event.key === 'Escape') {
        if (event.key === 'Escape') write(original);
        field.blur();
      } else return;
      event.preventDefault();
      event.stopPropagation();
    });
    return (n, text) => {
      if (draft !== n) {
        draft = undefined;
        if (field.value !== text) field.value = text;
      }
      if (stepper) {
        // A keyboard user reaching an endpoint should keep focus.
        setAttribute(less, 'aria-disabled', n <= min ? 'true' : null);
        setAttribute(more, 'aria-disabled', n >= end ? 'true' : null);
      }
    };
  }

  let sliderId = 0;
  function control(label, input, read, write, { parent = controls, format, dial, editor, pause } = {}) {
    const separate = editor || input.localName === 'select';
    const row = part(separate ? 'div' : 'label', 'control', parent);
    const caption = part(separate ? 'label' : 'span', 'control-label', row);
    const name = labelText(doc, label, caption);
    if (editor) caption.htmlFor = input.id = 'mw-slider-' + ++sliderId;
    input.setAttribute('aria-label', name);
    input.setAttribute('part', 'input');
    if (dial) {
      const face = part('span', 'dial', row);
      face.append(input);
      attachDial(face, input, watch);
    } else row.append(input);
    if (input.type === 'range') {
      const value = part('span', 'control-value', row);
      const update = editor && numberEditor(value, input, name, editor);
      if (!update) value.setAttribute('aria-hidden', 'true');
      watch(() => {
        const n = read();
        const text = String(format(n) ?? '');
        if (update) update(n, text);
        else setText(value, text);
        setAttribute(input, 'aria-valuetext', text);
      });
    }
    // Listen to both native editing and commit events. Emit one host input
    // per changed value, including keyboard changes inside the shadow tree.
    let previous = read();
    function changed(force = false, paused = false) {
      const current = read();
      if (!force && Object.is(current, previous)) {
        if (paused) refresh(false);
        return;
      }
      previous = current;
      refresh(true);
    }
    function edit(event) {
      if (event.type === 'input') event.stopPropagation();
      changed(interruptInput(input), pause?.());
    }
    input.addEventListener('input', edit);
    input.addEventListener('change', edit);
    return styleable({
      input, element: row,
      get value() { return read(); },
      set value(next) { write(next); changed(); }
    }, row);
  }

  function range(label, { min = 0, max = 1, step = 'any', value = min, unit = '', format, dial, stepper = false } = {}, parent, pause) {
    if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(max - min) || min >= max) {
      throw new RangeError('A slider needs finite, increasing bounds.');
    }
    if (step !== 'any' && !(Number.isFinite(step) && step > 0)) {
      throw new RangeError('A slider step must be positive or "any".');
    }
    const input = doc.createElement('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = max;
    const end = input.valueAsNumber;
    input.value = value;
    const print = format ?? (n => (step === 'any' ? Number(n.toPrecision(5)) : input.value) + String(unit));
    const editor = !parent && !dial && !format && !unit && { end, stepper };
    const binding = control(label, input, () => input.valueAsNumber, next => { input.value = next; },
      { parent, format: print, dial, editor, pause });
    Object.assign(binding, { min, max, step });
    return { input, binding, end };
  }

  function play(label, { duration = 5000, loop = false, ...options } = {}) {
    if (!(Number.isFinite(duration) && duration > 0)) throw new RangeError('Playback duration must be positive.');
    const group = part('div', 'playback', controls);
    const { input, binding, end } = range(label, options, group, pause);
    const name = input.getAttribute('aria-label');
    const button = styleable(part('button', 'button', group));
    button.type = 'button';
    const icon = playbackIcon(button);
    if (options.dial) button.class('dial-button');
    const win = doc.defaultView;
    const low = binding.min;
    const span = end - low;
    let frame = null;
    let playback = null;
    function display() {
      const action = frame !== null ? 'Pause' : !loop && binding.value >= end ? 'Replay' : 'Play';
      setAttribute(icon, 'd', playbackPaths[action]);
      setAttribute(icon, 'fill', action === 'Replay' ? 'none' : null);
      setAttribute(button, 'aria-label', action + ' ' + name);
    }
    function pause() {
      if (frame === null) return false;
      win.cancelAnimationFrame(frame);
      frame = playback = null;
      return true;
    }
    function stop() {
      if (pause()) refresh(false);
    }
    function advance(value) {
      try {
        if (binding.value !== value) binding.value = value;
        else refresh(false);
      } catch (error) {
        pause();
        display();
        throw error;
      }
    }
    button.addEventListener('click', () => {
      if (frame !== null) return stop();
      if (input.disabled || isHidden(host) || span <= 0) return;
      if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        binding.value = binding.value >= end ? low : end;
        return;
      }
      const start = binding.value >= end ? low : binding.value;
      const time = win.performance.now();
      const run = {};
      function tick(now) {
        if (input.disabled || isHidden(host)) return stop();
        const progress = (start - low) / span + Math.max(0, now - time) / duration;
        const finished = !loop && progress >= 1;
        const next = finished ? end : low + span * (progress % 1);
        if (binding.value !== next) advance(next);
        if (playback !== run) return; // A listener paused or restarted playback.
        if (finished) stop();
        else frame = win.requestAnimationFrame(tick);
      }
      playback = run;
      frame = win.requestAnimationFrame(tick);
      advance(start);
    });
    watch(display);
    input.addEventListener('pointerdown', stop);
    onDisabled(input, disabled => {
      setDisabled(button, disabled || span <= 0);
      if (disabled) stop();
    });
    onConnect(() => onHidden(host, stop));
    return styleable({
      input, element: group, stop, playButton: button, min: low, max: binding.max, step: binding.step,
      get playback() { return playback; },
      get playing() { return frame !== null; },
      get value() { return binding.value; },
      set value(next) { stop(); binding.value = next; }
    }, group);
  }

  let choiceId = 0;
  function picker(label, options, initial = options?.[0], segmented = false) {
    if (!Array.isArray(options) || !options.length || !options.every(option => typeof option === 'string')) {
      throw new TypeError('Provide a nonempty list of string choices.');
    }
    options = options.slice();
    if (segmented && new Set(options).size !== options.length) {
      throw new TypeError('Each segment needs a distinct choice.');
    }
    const input = doc.createElement('select');
    for (const value of options) {
      const option = doc.createElement('option');
      option.value = value;
      option.textContent = value;
      input.append(option);
    }
    function write(next) {
      if (!options.includes(next)) throw new RangeError('Unknown choice: ' + next);
      input.value = next;
    }
    write(initial);
    const binding = control(label, input, () => input.value, write);
    presentChoices(binding, options, segmented, 'mw-choice-' + ++choiceId, { part, watch, onConnect, onDisabled });
    return binding;
  }

  function toggle(label, initial = false) {
    const input = doc.createElement('input');
    input.type = 'checkbox';
    input.checked = initial;
    return control(label, input, () => input.checked, next => { input.checked = next; });
  }

  const api = { root: views, watch, act, onConnect };
  const widget = {
    host, views, controls, results, layout: placement.layout, theme: appearance.theme,
    get params() { return host.params; },
    state, toggle, watch, act, onConnect, play,
    select(label, options, initial) { return picker(label, options, initial); },
    choice(label, options, initial) { return picker(label, options, initial, true); },
    slider(label, options) { return range(label, options).binding; },
    button(label, fn) {
      if (typeof fn !== 'function') throw new TypeError("Use button('Label', () => action()).");
      const button = part('button', 'button', controls);
      const name = labelText(doc, label, button);
      if (name !== label) button.setAttribute('aria-label', name);
      button.type = 'button';
      button.addEventListener('click', () => act(fn));
      let unwatch;
      button.enabledWhen = condition => {
        if (typeof condition !== 'function' && !isBinding(condition)) {
          throw new TypeError('Pass a control or a function to .enabledWhen().');
        }
        unwatch?.();
        unwatch = watch(() => setDisabled(button, !read(condition)));
        return button;
      };
      return styleable(button);
    },
    readout(label, source) {
      const row = part('label', 'result', results);
      const name = labelText(doc, label, part('span', 'result-label', row));
      const output = part('output', 'result-value', row);
      output.setAttribute('aria-label', name);
      output.setAttribute('aria-live', 'off');
      watch(() => {
        const value = String(read(source) ?? '');
        if (output.value !== value) {
          output.value = value;
          if (connected) readingsChanged = true;
        }
      });
      return styleable(output);
    },
    expose(source) { exposed = source; },
    view(element, update) {
      if (element?.setAttribute && Object.isExtensible(element)) styleable(element);
      placement.addView(element);
      if (update) watch(() => update(element));
      return element;
    },
    grid(options) { return createGrid(api, options); }
  };

  return {
    get value() { return read(exposed); },
    refresh() { refresh(false); },
    applyTheme: appearance.apply,
    connect() {
      if (!initialized) {
        appearance.apply();
        setup(widget, afterRender, api);
        placement.ready();
        initialized = true;
      }
      if (connected) return;
      resume();
      connected = true;
      runHooks(true);
    },
    disconnect() {
      if (!connected) return;
      connected = false;
      pause();
      if (settle !== undefined) {
        clearTimeout(settle);
        endReadingChange();
      }
      runHooks(false);
    }
  };
}

export function defineWidget(tag, setup) {
  if (typeof setup !== 'function') throw new TypeError('defineWidget() needs a setup function.');
  return registerWidget(tag, widget => setup(widget));
}

export function registerWidget(tag, setup) {
  class Widget extends HTMLElement {
    static observedAttributes = ['theme'];
    #params = {};
    #instance;

    constructor() {
      super();
      this.#instance = createWidgetInstance(this, setup);
      // Keep params assigned before this element's definition was loaded.
      if (Object.hasOwn(this, 'params')) {
        const initial = this.params;
        delete this.params;
        this.params = initial;
      }
    }

    get params() { return this.#params; }
    set params(value) {
      this.#params = value ?? {};
      this.#instance.refresh();
    }
    get value() { return this.#instance.value; }
    attributeChangedCallback() { this.#instance.applyTheme(); }
    connectedCallback() { this.#instance.connect(); }
    disconnectedCallback() { this.#instance.disconnect(); }
  }
  customElements.define(tag, Widget);
  return Widget;
}
