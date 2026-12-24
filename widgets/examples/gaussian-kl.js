MathWidgets.scene('gaussian-kl', s => {
  const mw = MathWidgets;
  // P is adjustable. Q is the standard normal reference from the lecture's KL slide.
  const mean = s.slider('Mean $\\mu$', { min: -2, max: 2, step: 0.05, value: s.params.startMean ?? 1, history: true });
  const spread = s.slider('Standard deviation $\\sigma$', {
    min: 0.5, max: 1.5, step: 0.05, value: s.params.startSpread ?? 0.75, history: true
  });
  const density = (x, m, sigma) => Math.exp(-0.5 * ((x - m) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
  const p = x => density(x, mean.value, spread.value);
  const q = x => density(x, 0, 1);

  // D(N(a, u²) || N(b, v²)), with natural logarithms so the result is in nats.
  const kl = (a, u, b, v) => Math.log(v / u) + (u ** 2 + (a - b) ** 2) / (2 * v ** 2) - 0.5;
  const forward = () => kl(mean.value, spread.value, 0, 1);
  const reverse = () => kl(0, 1, mean.value, spread.value);
  const range = [-6, 6];
  const plot = s.plot({
    label: 'Adjustable Gaussian density P and dashed standard normal reference Q',
    x: { range, ticks: [-6, -4, -2, 0, 2, 4, 6], label: 'Position x' },
    y: { range: [0, 0.86], ticks: [0, 0.2, 0.4, 0.6, 0.8], label: 'Probability density' }
  });
  const P = mw.graph(p, range), Q = mw.graph(q, range);
  const peak = P.point(mean);
  s.attach(P, { plot, label: '$P$, adjustable Gaussian' });
  s.attach(Q, { plot, color: 'var(--geometry-highlight)', dash: true, label: '$Q$, standard normal' });
  s.attach(peak, {
    plot,
    label: 'Peak of P. Drag to change its mean.', drag: mean
  });

  s.button('Match reference', () => {
    mean.value = 0;
    spread.value = 1;
  }).enabledWhen(() => mean.value !== 0 || spread.value !== 1);
  s.history();
  s.readout('$D_{\\mathrm{KL}}(P\\parallel Q)$ in nats', () => forward().toFixed(4));
  s.readout('$D_{\\mathrm{KL}}(Q\\parallel P)$ in nats', () => reverse().toFixed(4));
  s.expose(() => ({ mean: mean.value, spread: spread.value, forward: forward(), reverse: reverse() }));
});
