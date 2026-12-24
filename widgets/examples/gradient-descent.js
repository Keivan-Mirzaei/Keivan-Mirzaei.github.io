MathWidgets.scene('gradient-descent', s => {
  const mw = MathWidgets;
  const start = () => Number.isFinite(s.params.start) ? s.params.start : 2;
  const p = s.state(start());
  const eta = s.slider('Step size η', { min: 0, max: 2, step: 0.05, value: 0.5 });
  const cost = x => x * x / 2;

  const range = [-2.5, 2.5];
  const plot = s.plot({
    label: 'One step on the quadratic cost curve',
    x: { range, ticks: [-2, -1, 0, 1, 2], label: 'x' },
    y: { range: [-0.2, 3.2], ticks: [0, 1, 2, 3], label: 'Cost' }
  });
  const curve = mw.graph(cost, range);
  const current = mw.point(() => [p.value, cost(p.value)]);
  s.attach(curve, { plot, color: 'var(--widget-curve, #0f766e)', width: 4, label: 'Cost' });
  s.attach(current, { plot, color: 'var(--geometry-highlight, #c2410c)', label: 'Current position' });

  s.button('Take one step', () => { p.value -= eta.value * p.value; });
  s.button('Start over', () => { p.value = start(); });
  s.readout('Position', () => Number(p.value.toPrecision(5)));
  s.expose(p);
});
