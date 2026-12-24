import { setAttribute, setDisabled, setText, styleable } from './parts.mjs';
import { labelText } from './math.mjs';

// A step describes one group of simultaneous moves. Capture just their values
// when the presenter advances, so going back preserves unrelated exploration.
export function createSteps(s, motion) {
  const entries = [];
  const seen = new Set();
  let layout = 'counter';
  let visited, defining = false, built = false;

  function add(label, describe, timing) {
    if (built || defining) throw new Error('Define steps directly inside the scene setup.');
    if (typeof label !== 'string' || !label.trim() || typeof describe !== 'function') {
      throw new TypeError('Use s.step("Label", () => s.draw(curve)).');
    }
    let move;
    defining = true;
    try { move = describe(); } finally { defining = false; }
    const moves = Array.isArray(move) ? [...move] : [move];
    const plans = moves.flat(Infinity);
    if (!plans.length || plans.some(p => typeof p !== 'function' && !p?.binding)) {
      throw new TypeError('Return a move or an array of moves from each step.');
    }
    const hidden = [];
    for (const plan of plans) {
      if (plan.visibility === undefined || seen.has(plan.binding)) continue;
      seen.add(plan.binding);
      if (plan.visibility === 1) hidden.push(plan.binding);
    }
    // One reveal can include hundreds of marks. Hide them in one redraw.
    if (hidden.length) s.act(() => {
      for (const binding of hidden) binding.value = 0;
    });
    if (timing !== undefined) moves.push(timing);
    entries.push({ label, moves, name: labelText(doc, label) });
    return controls;
  }

  function rewind(index) {
    if (!visited || index < 0 || index >= controls.index) return false;
    s.act(() => {
      for (let i = controls.index - 1; i >= index; i--) {
        for (const [binding, value] of visited.value[i]) binding.value = value;
      }
      visited.value = visited.value.slice(0, index);
    });
    return true;
  }

  const doc = s.host.ownerDocument;
  const nav = doc.createElement('div');
  nav.setAttribute('part', 'step-controls');
  function capture(bindings) {
    const old = Array.from(bindings, b => [b, b.value]);
    visited.value = [...visited.value, old];
  }
  function goTo(index) {
    if (!Number.isInteger(index) || index < 0 || index > entries.length) {
      throw new RangeError('Choose a step from 0 to ' + entries.length + '.');
    }
    if (index <= controls.index) return Promise.resolve(rewind(index));
    if (!visited || motion.playing) return Promise.resolve(false);
    // Evaluate relative moves in order. Only animate the destination, and
    // keep the entire jump in a single history entry.
    return s.act(() => {
      for (let i = controls.index; i < index - 1; i++) {
        motion.playStep(entries[i].moves, capture, true);
      }
      return motion.playStep(entries[index - 1].moves, capture);
    });
  }
  const controls = Object.freeze(styleable({
    get element() { return nav; },
    get index() { return visited?.value.length ?? 0; },
    get length() { return entries.length; },
    layout(name) {
      if (!['counter', 'dots', 'names'].includes(name)) {
        throw new RangeError("Use step layout 'counter', 'dots' or 'names'.");
      }
      if (built) throw new Error('Choose the step layout during scene setup.');
      layout = name;
      return controls;
    },
    goTo,
    next() {
      return controls.index === entries.length ? Promise.resolve(false) : goTo(controls.index + 1);
    },
    back: () => rewind(controls.index - 1),
    reset: () => rewind(0)
  }, nav));

  function counter() {
    const back = s.button('Back', controls.back).class('step-back');
    const count = doc.createElement('span');
    count.setAttribute('part', 'step-count');
    count.setAttribute('aria-hidden', 'true');
    const next = s.button('Start', () => {
      if (motion.playing) return;
      return controls.index === entries.length ? controls.reset() : controls.next();
    }).class('step-next');
    nav.append(back, count, next);
    s.watch(() => {
      const i = controls.index;
      if (i === 0 && s.host.shadowRoot.activeElement === back) next.focus({ preventScroll: true });
      setDisabled(back, i === 0);
      // Keep keyboard focus while a move temporarily locks the forward button.
      setAttribute(next, 'aria-disabled', motion.playing ? 'true' : null);
      setText(count, i + ' / ' + entries.length);
      setText(next, i === 0 ? 'Start' : i === entries.length ? 'Restart' : 'Next');
      setAttribute(next, 'data-restart', i === entries.length ? '' : null);
    });
  }

  function choices() {
    const keys = entries.map(({ label, name }, j) => {
      const n = j + 1;
      const button = s.button(label, () => goTo(controls.index === n ? 0 : n));
      button.setAttribute('part', 'step-choice');
      button.setAttribute('aria-label', name + ', step ' + n + ' of ' + entries.length);
      nav.append(button);
      return button;
    });
    s.watch(() => {
      const i = controls.index;
      keys.forEach((key, j) => {
        const current = j + 1 === i;
        setAttribute(key, 'aria-current', current ? 'step' : null);
        setAttribute(key, 'title', current ? 'Restart' : entries[j].name);
        setDisabled(key, motion.playing && j + 1 > i);
      });
    });
    return keys;
  }

  function ready() {
    built = true;
    if (!entries.length) return;
    visited = s.state([]);
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Lesson steps');
    nav.setAttribute('data-layout', layout);
    s.controls.append(nav);
    const keys = layout === 'counter' ? counter() : choices();
    const status = doc.createElement('span');
    status.setAttribute('part', 'step-caption');
    status.setAttribute('aria-live', 'polite');
    nav.append(status);
    s.watch(() => {
      const i = controls.index;
      setText(status, 'Step ' + i + ' of ' + entries.length + '. ' + (i ? entries[i - 1].name : 'Start'));
    });
    nav.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const i = controls.index;
      const target = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: entries.length }[event.key];
      if (!Number.isInteger(target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (target < 0 || target > entries.length) return;
      goTo(target);
      keys?.[Math.max(0, controls.index - 1)].focus({ preventScroll: true });
    });
  }
  return { add, ready, controls, get defining() { return defining; } };
}
