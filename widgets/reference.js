// Pair the Learning timeline with the API sections on this page.
function setupTopicNavigation({ alignTopicTrack, focusTopic, enableProblemNumberStrip }) {
  const chain = document.querySelector('.api-index .topic-chain');
  const links = [...chain.querySelectorAll('.topic-chain-link')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  let current;
  let threshold;

  alignTopicTrack(chain);
  const reveal = enableProblemNumberStrip(chain, () => chain.querySelector('a:focus-visible') ?? current);
  chain.addEventListener('dragstart', event => event.preventDefault());
  chain.addEventListener('focusin', event => {
    if (event.target.matches('a:focus-visible')) reveal();
  });
  chain.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const i = links.indexOf(event.target === chain ? current : event.target);
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: links.length - 1 }[event.key];
    if (i < 0 || next === undefined) return;
    event.preventDefault();
    links[next]?.focus();
  });

  function showTopic() {
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const i = atEnd ? links.length - 1 : sections.findLastIndex(section => section.getBoundingClientRect().top <= threshold);
    const active = links[Math.max(0, i)];
    if (active === current) return;
    current?.removeAttribute('aria-current');
    current = active;
    current.setAttribute('aria-current', 'location');
    focusTopic(chain, current);
    reveal();
  }

  function resize() {
    const root = document.documentElement;
    root.style.setProperty('--api-timeline-height', chain.offsetHeight + 'px');
    threshold = parseFloat(getComputedStyle(root).scrollPaddingTop) + 1;
    showTopic();
  }
  addEventListener('scroll', showTopic, { passive: true });
  addEventListener('hashchange', showTopic);
  new ResizeObserver(resize).observe(chain);
  resize();
}

// The portable guide embeds the same modules for use without a web server.
if (document.body.hasAttribute('data-site-shell')) {
  Promise.all([
    import('../assets/js/lib/path-rails.mjs'),
    import('../assets/js/lib/problem-number-strip.mjs')
  ]).then(([rails, strip]) => setupTopicNavigation({ ...rails, ...strip }));
}

MathWidgets.scene('rms-demo', s => {
  const x = s.slider('x', { min: 1, max: 12, step: 1, value: 3 });
  const rms = () => Math.sqrt((x.value ** 2 + 4 ** 2) / 2).toFixed(2);
  s.math`\sqrt{\frac{${x}^2 + 4^2}{2}} \approx ${rms}`;
});

MathWidgets.scene('variance-demo', s => {
  const sigma = s.slider('Standard deviation $\\sigma$', {
    min: 0.1, max: 2, step: 0.1, value: 1.2
  });
  s.readout('Variance $\\sigma^2 =$', () => (sigma.value ** 2).toFixed(2));
});

MathWidgets.scene('adjacent-angles', s => {
  const mw = MathWidgets;
  const arc = mw.semicircle(mw.point(-1, 0), mw.point(1, 0));
  const O = mw.point(0, 0);
  const angle = s.state(56);
  const P = arc.point({
    min: 36, max: 144,
    get value() { return angle.value; },
    set value(v) { angle.value = Math.round(v); }
  });

  s.bounds(-1.16, 1.16, -.15, 1.1);
  s.attach(arc.left, { label: 'A', dx: 0, dy: 16 });
  s.attach(arc.right, { label: 'B', dx: 0, dy: 16 });
  s.attach(arc);
  s.attach(O, { label: 'O', dx: 0, dy: 16 });
  s.attach(P, { label: 'P', dx: 0, dy: -23 }).draggable();
  const line = { color: 'var(--geometry-accent)', width: 2.35 };
  s.attach(mw.segment(arc.left, arc.right), line);
  s.attach(mw.segment(O, P), line);
  s.attach(mw.angle(arc.left, O, P), mw.angle(P, O, arc.right));
  s.history();
});

MathWidgets.scene('measured-triangle', s => {
  const mw = MathWidgets;
  const x = s.state(4, { min: 2.65, max: 4.8 });
  const y = s.state(3, { min: 2.3, max: 3.65 });
  const A = mw.point(0, 0);
  const B = mw.point(x, 0);
  const P = mw.point(x, y);

  s.bounds(-.5, 5.6, -.7, 4.25, 'Right triangle ABP with live side lengths');
  s.attach(A, { label: 'A', dx: -14, dy: 14 });
  s.attach(B, { label: 'B', dx: 14, dy: 14 });
  s.attach(P, { label: 'P', dx: 15, dy: -18 }).draggable();
  const edge = { length: () => s.params.length ?? true, color: 'var(--geometry-accent)', width: 2.35 };
  s.attach(mw.segment(A, B), edge);
  s.attach(mw.segment(B, P), edge);
  s.attach(mw.segment(P, A), edge);
  s.attach(mw.angle(A, B, P), { label: false, radius: 19 });
  s.history();
});

MathWidgets.scene('marked-trapezoid', s => {
  const mw = MathWidgets;
  const x = s.state(2, { min: 1.55, max: 2.75 });
  const y = s.state(3.2, { min: 2.1, max: 4 });
  const A = mw.point(-4, 0);
  const B = mw.point(4, 0);
  const C = mw.point(x, y);
  const D = mw.point(() => [-C.x, C.y]);
  const base = mw.segment(A, B);
  const H = mw.project(C, base);

  s.bounds(-4.15, 4.15, -.3, 4.35, {
    label: 'Isosceles trapezoid ABCD with height CH', maxHeight: 316
  });
  s.attach(A, { label: 'A', dx: -12, dy: 15 });
  s.attach(B, { label: 'B', dx: 12, dy: 15 });
  s.attach(C, { label: 'C', dx: 25, dy: -19 }).draggable();
  s.attach(D, { label: 'D', dx: -11, dy: -15 });

  const edge = { color: 'var(--geometry-accent)', width: 2.2 };
  s.attach(base, { ...edge, mark: 'parallel' });
  s.attach(mw.segment(C, D), { ...edge, mark: 'parallel' });
  s.attach(mw.segment(A, D), { ...edge, mark: 'equal' });
  s.attach(mw.segment(B, C), { ...edge, mark: 'equal' });

  s.attach(H, { label: 'H', dx: 0, dy: 19 });
  s.attach(mw.segment(C, H), { dash: true, color: 'var(--geometry-guide)' });
  s.attach(mw.angle(A, H, C), { label: false, radius: 19 });
  s.history();
});

MathWidgets.scene('projection-demo', s => {
  const mw = MathWidgets;
  const A = mw.point(0, 0);
  const B = mw.point(8, 1.7);
  const x = s.state(4.65, { min: 1.75, max: 6 });
  const y = s.state(4.45, { min: 3, max: 5.5 });
  const P = mw.point(x, y);
  const base = mw.segment(A, B);
  const H = mw.project(P, base);

  s.bounds(-1, 9, -.6, 5.8, {
    label: 'Projection of P onto segment AB', maxHeight: 332
  });
  s.attach(A, { label: 'A', dx: -4, dy: 20 });
  s.attach(B, { label: 'B', dx: 10, dy: 17 });
  s.attach(P, { label: 'P', dx: 24, dy: -19 }).draggable();
  s.attach(base).class('base');
  s.attach(H, { label: 'H', dx: 4, dy: 21 }).class('foot');
  s.attach(mw.segment(A, H)).class('band');
  s.attach(mw.segment(A, H)).class('ah');
  s.attach(mw.segment(H, P)).class('ph');
  s.attach(mw.segment(A, P)).class('ap');
  s.attach(mw.angle(A, H, P), { label: false, radius: 19 });
  s.attach(mw.segment(A, mw.lerp(A, B, -.18))).class('extension');
  s.attach(mw.segment(B, mw.lerp(A, B, 1.18))).class('extension');
  s.history();
});

MathWidgets.scene('compare-waves', s => {
  const mw = MathWidgets;
  const legend = s.host.getAttribute('legend') ?? undefined;
  const at = legend === 'live' ? s.slider('Angle (rad)', { min: -1.57, max: 4.71, step: .01, value: 1.05 }) : undefined;
  const range = [-1.57, 4.71];
  const plot = s.plot({ x: range, y: [-1.4, 1.4], legend, at });

  s.attach(mw.graph(Math.sin, range), { plot, label: '$\\sin x$' });
  s.attach(mw.graph(Math.cos, range), { plot, label: '$\\cos x$' });
  s.attach(mw.graph(x => -Math.sin(x), range), { plot, label: '$-\\sin x$' });
});

MathWidgets.scene('compare-steps', s => {
  const mw = MathWidgets;
  const f = mw.graph(Math.sin, [-4, 4]);
  const P = f.point(0.4);
  const line = f.tangent(P);

  s.axes(f.range, [-1.8, 1.8], { label: 'Sine curve and tangent at P' });
  s.attach(f);
  s.attach(P, { label: 'P' }).draggable();
  s.attach(line);
  s.readout('Slope', () => line.slope.toFixed(3));
  s.steps.layout(s.host.parentElement.dataset.example);
  s.step('Curve', () => s.draw(f));
  s.step('Tangent', () => s.fadeIn(line));
  s.step('Crest', () => s.viewOf(P).moveTo(Math.PI / 2), { duration: 950 });
});

MathWidgets.scene('curve-history', s => {
  const mw = MathWidgets;
  const A = mw.point(0, 0.35);
  const B = mw.point(6, 2.65);
  const P = mw.point(1.6, 2.85);
  const Q = mw.point(4.4, 0.15);
  const curve = mw.path(Array.from({ length: 81 }, (_, i) => {
    const t = i / 80;
    const E = mw.lerp(A, P, t), F = mw.lerp(P, Q, t), G = mw.lerp(Q, B, t);
    return mw.lerp(mw.lerp(E, F, t), mw.lerp(F, G, t), t);
  }));

  s.bounds(0, 6, 0, 3, { label: 'Bézier curve with draggable handles P and Q' });
  s.attach(A, { label: 'A', dx: -13, dy: 14 });
  s.attach(B, { label: 'B' });
  s.attach(P, { label: 'P', dx: 16, dy: -14 }).draggable();
  s.attach(Q, { label: 'Q', dx: -16, dy: 14 }).draggable();
  const guide = { dash: true, width: 1.4, color: 'var(--geometry-guide)' };
  s.attach(mw.segment(A, P), guide);
  s.attach(mw.segment(Q, B), guide);
  s.attach(curve, { color: 'var(--widget-curve)' });
  const coordinates = p => () => '(' + p.x.toFixed(2) + ', ' + p.y.toFixed(2) + ')';
  s.readout('$P$', coordinates(P));
  s.readout('$Q$', coordinates(Q));
  s.history();
});

for (const picker of document.querySelectorAll('.legend-picker')) {
  const choices = picker.querySelectorAll('button');
  const panels = picker.parentElement.querySelectorAll(':scope > [data-example]');
  const triangle = picker.parentElement.querySelector('measured-triangle');
  for (const button of choices) {
    button.addEventListener('click', () => {
      for (const choice of choices) choice.setAttribute('aria-pressed', choice === button);
      for (const panel of panels) panel.hidden = panel.dataset.example !== button.value;
      if (triangle) triangle.params = { length: button.value };
    });
  }
}

for (const code of document.querySelectorAll('.reference pre > code')) {
  const block = code.parentNode;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.setAttribute('aria-live', 'polite');
  const bar = document.createElement('div');
  bar.className = 'code-tools';
  bar.append(block.dataset.file ?? 'JavaScript', button);
  block.before(bar);
  let timer;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      // Some browsers disallow clipboard access for local files.
      const selection = getSelection();
      selection.selectAllChildren(code);
      button.textContent = 'Selected';
    }
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = 'Copy'; }, 1800);
  });
}
