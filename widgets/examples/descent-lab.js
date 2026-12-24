MathWidgets.scene('descent-lab', s => {
  const mw = MathWidgets;
  // The two-well cost and its derivative from the lecture's optimization-lecture.mjs.
  const cost = x => 0.9 * (x ** 4 / 4 + x ** 3 / 30 - x ** 2 / 2 - x / 10);
  const slope = x => 0.9 * (x + 1) * (x + 0.1) * (x - 1);
  const onCurve = x => [x, cost(x)];

  const x = s.state(1.4);
  const past = s.state([]);
  const rate = s.slider('Learning rate $\\eta$', { min: 0.05, max: 1.2, step: 0.05, value: 0.35, history: true });
  const trail = s.toggle('Show previous steps', true);
  const next = () => x.value - rate.value * slope(x.value);
  const range = [-1.6, 1.6];
  const plot = s.plot({
    label: 'Gradient descent on a landscape with two valleys',
    x: { range, ticks: [-1.5, -1, 0, 1, 1.5], label: 'Position x' },
    y: { range: [-0.34, 0.38], ticks: [-0.3, -0.15, 0, 0.15, 0.3], label: 'Cost G(x)' }
  });
  const trailColor = 'var(--widget-secondary)';
  const stepColor = 'var(--geometry-highlight)';
  const path = mw.path(() => trail.value ? [...past.value, x.value].map(onCurve) : []);
  const previous = mw.point(() => trail.value && past.value.length ? onCurve(past.value.at(-1)) : [NaN, NaN]);
  const proposal = mw.path(() => s.playing ? [] : [onCurve(x.value), onCurve(next())]);
  const target = mw.point(() => s.playing ? [NaN, NaN] : onCurve(next()));
  const current = mw.point(() => onCurve(x.value));

  s.attach(mw.graph(cost, range), { plot, label: 'Cost' });
  s.attach(path, { plot, color: trailColor, width: 2.5, label: 'Segments joining past iterates' });
  s.attach(previous, { plot, color: trailColor, radius: 4, label: 'Previous iterate' });
  s.attach(proposal, { plot, color: stepColor, dash: true, label: 'Proposed step' });
  s.attach(target, { plot, color: stepColor, radius: 4, label: 'Next iterate' });
  s.attach(current, {
    plot,
    label: 'Current iterate. Drag to choose a new start.', step: 0.05,
    drag: position => {
      if (position === x.value) return;
      x.value = Math.round(position * 100) / 100;
      if (past.value.length) past.value = [];
    }
  });

  const canStep = () => !s.playing && Math.abs(next() - x.value) > 0.00001;
  function step() {
    // Keep the path and its new endpoint together as one undoable step.
    return s.act(() => {
      past.value = [...past.value, x.value];
      return s.play(x.to(next(), { duration: 420 }));
    });
  }
  async function runSteps(n) {
    for (let i = 0; i < n && canStep(); i++) {
      if (!await step()) break; // A drag, undo or reset interrupted the move.
    }
  }
  s.button('Take one step', step)
    .class('single-step').enabledWhen(canStep);
  s.button('Run 5 steps', () => runSteps(5))
    .class('run-steps').enabledWhen(canStep);
  s.history();
  s.readout('Steps', () => past.value.length);
  s.readout('Position $x$', () => x.value.toFixed(3));
  s.readout('Cost $G(x)$', () => cost(x.value).toFixed(4));
  s.expose(() => ({ x: x.value, cost: cost(x.value), steps: past.value.length }));
});
