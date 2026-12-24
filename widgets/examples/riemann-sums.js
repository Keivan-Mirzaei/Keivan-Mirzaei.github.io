MathWidgets.scene('riemann-sums', s => {
  const mw = MathWidgets;
  const profiles = {
    'Increasing': x => x * x,
    'Decreasing': x => (2 - x) ** 2,
    'Rise and fall': x => 4 * x * (2 - x)
  };
  const graph = s.select('Choose a graph', Object.keys(profiles), 'Increasing');
  const count = s.slider('Number of rectangles', { min: 1, max: 64, step: 1, value: 4 });
  const rule = s.choice('Rectangle heights', ['Lower sum', 'Upper sum'], 'Upper sum');
  const f = x => profiles[graph.value](x);

  function rectangles() {
    return Array.from({ length: count.value }, (_, i) => {
      const left = 2 * i / count.value;
      const right = 2 * (i + 1) / count.value;
      const heights = [f(left), f(right)];
      // The rise-and-fall profile has an interior maximum at x = 1.
      if (graph.value === 'Rise and fall' && left < 1 && right > 1) heights.push(f(1));
      const height = rule.value === 'Upper sum' ? Math.max(...heights) : Math.min(...heights);
      return [left, 0, right, height];
    });
  }

  const range = [0, 2];
  const plot = s.plot({
    label: 'Lower and upper rectangles on the interval from zero to two',
    x: { range, ticks: [0, 0.5, 1, 1.5, 2], label: 'x' },
    y: { range: [0, 4.3], ticks: [0, 1, 2, 3, 4], label: 'Height' }
  });
  const bars = mw.rectangles(rectangles);
  s.attach(bars, { plot });
  s.attach(mw.graph(f, range), { plot });
  s.readout('Rectangle sum', () => {
    const sum = bars.boxes.reduce((total, [left, , right, height]) => total + (right - left) * height, 0);
    return Number(sum.toFixed(4));
  });
});
