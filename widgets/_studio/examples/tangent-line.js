MathWidgets.scene('tangent-line', s => {
  const mw = MathWidgets;
  const second = s.state(2.2);
  const range = [0, 2.5];
  const f = mw.graph(x => x * x, range);
  const anchor = f.point(1);
  const moving = f.point(second);
  // A line of slope m through (1, 1) has height 1 + m(x - 1).
  const throughAnchor = m => [[0, 1 - m], [2.5, 1 + 1.5 * m]];
  const tangent = mw.path(throughAnchor(2));
  const secant = mw.path(() => second.value === 1 ? [] : throughAnchor(second.value + 1));

  const plot = s.plot({
    label: 'A secant approaching the tangent to the parabola at (1, 1)',
    x: { range, ticks: [0, 0.5, 1, 1.5, 2, 2.5], label: 'x' },
    y: { range: [-1, 6.5], ticks: [0, 2, 4, 6], label: 'y' }
  });
  const curveColor = 'var(--widget-curve, #285b46)';
  s.attach(f, { plot, color: curveColor, label: 'Parabola' });
  s.attach(tangent, { plot, color: 'var(--geometry-highlight, #a67936)', label: 'Tangent' });
  s.attach(secant, { plot, color: 'var(--widget-secondary, #617a9a)', dash: '6 4', label: 'Secant' });
  s.attach(anchor, { plot, color: curveColor, label: 'Fixed point' });
  s.attach(moving, {
    plot, color: 'var(--widget-secondary, #2563a3)', label: 'Second point input', step: 0.1,
    drag: x => { second.value = Math.round(10 * x) / 10; }
  });
  s.readout('Secant slope', () => second.value === 1 ? 'Undefined' : Number((second.value + 1).toFixed(1)));
  s.readout('Tangent slope', () => 2);
});
