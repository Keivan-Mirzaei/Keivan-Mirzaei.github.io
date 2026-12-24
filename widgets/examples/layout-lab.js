MathWidgets.scene('layout-lab', s => {
  const mw = MathWidgets;
  s.layout({
    controls: 'right',
    formula: 'top',
    results: 'bottom'
  });

  const a = s.slider('Amplitude', {
    min: 0.25, max: 2, step: 0.25, value: 1.5
  });
  const k = s.slider('Frequency', {
    min: 1, max: 5, step: 1, value: 2
  });

  const π = Math.PI;
  const range = [-π, π];
  s.axes(range, [-2.25, 2.25], {
    label: 'Sine wave with a movable point',
    x: { ticks: [-π, 0, π], format: x =>
      x === 0 ? '0' : x < 0 ? '−π' : 'π' }
  });
  const wave = mw.graph(x => a.value * Math.sin(k.value * x), range);
  const P = wave.point(0.45);
  s.attach(wave);
  s.attach(P, { label: 'P' }).draggable();
  s.math`y = ${a}\sin(${k}x)`;

  s.button('Find a peak', () =>
    s.play(s.viewOf(P).moveTo(π / (2 * k.value)))
  );
  s.readout('x', () => P.x.toFixed(2));
  s.readout('y', () => P.y.toFixed(2));
  s.readout('Period', () => (2 * π / k.value).toFixed(2));
});
