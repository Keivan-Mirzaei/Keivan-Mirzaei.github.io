MathWidgets.scene('fourier-waves', s => {
  const mw = MathWidgets;
  s.bounds(-2.75, 7.6, -1.85, 1.85, { label: 'Rotating vectors trace a Fourier sum' });
  const time = s.play('Phase', { min: 0, max: 360, value: 53, duration: 9000, unit: '°' });
  const count = s.slider('Terms', { min: 1, max: 9, step: 1, value: 4, stepper: true });
  const shape = s.select('Signal', ['Square', 'Sawtooth', 'Triangle']);
  const circles = s.toggle('Circles', true);
  const tau = 2 * Math.PI;
  const phase = () => time.value * Math.PI / 180;

  // Each term is a rotating vector. Its vertical component contributes
  // one sine wave to the approximation on the right.
  function term(i) {
    if (i >= count.value) return { k: 0, a: 0 };
    if (shape.value === 'Sawtooth') return { k: i + 1, a: 2 / (Math.PI * (i + 1)) };
    const k = 2 * i + 1;
    const a = shape.value === 'Square' ? 4 / (Math.PI * k) : 8 * (-1) ** i / (Math.PI * k) ** 2;
    return { k, a };
  }
  function tip(n, t) {
    let x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const { k, a } = term(i);
      x += a * Math.cos(k * t);
      y += a * Math.sin(k * t);
    }
    return [x, y];
  }
  const ends = Array.from({ length: count.max + 1 }, (_, n) => mw.point(() => tip(n, phase())));
  const signal = t => tip(count.value, t)[1];
  // Leave room for all nine vectors even when they line up at phase zero.
  const waveColor = 'var(--widget-curve)';
  const tipColor = 'var(--geometry-highlight)';
  const start = 2.9, length = 4.5;
  s.attach(mw.segment([start, 0], [start + length, 0]), { color: 'var(--widget-axis)', width: 1 });
  for (let i = 0; i < count.max; i++) {
    const circle = mw.circle(ends[i], () => circles.value ? Math.abs(term(i).a) : 0);
    const vector = mw.arrow(ends[i], ends[i + 1]);
    s.attach(circle, { width: 1.3 });
    s.attach(vector, { head: 7, color: waveColor });
  }
  const height = () => signal(phase());
  const P = mw.point(start, height);
  const wave = mw.path(() => Array.from({ length: 301 }, (_, i) =>
    [start + length * i / 300, signal(phase() - tau * i / 300)]
  ));
  s.attach(mw.segment(ends[count.max], P), { dash: true, color: tipColor, width: 1.5 });
  s.attach(wave, { color: waveColor, width: 'var(--widget-curve-width)' });
  s.attach(P, { color: tipColor, radius: 5 });
  s.readout('Fourier sum', () => Number(height().toFixed(3)));
  s.expose(() => ({ phase: time.value, terms: count.value, amplitude: height() }));
});
