MathWidgets.scene('rose-lab', s => {
  const mw = MathWidgets;
  const n = s.slider('Frequency', {
    min: 1, max: 9, step: 1, value: 5
  });
  s.axes([-1.2, 1.2], [-1.1, 1.1], {
    label: 'Rose curve', maxHeight: 330
  });

  function rose(scale) {
    return mw.parametric(t => {
      const r = scale * Math.cos(n.value * t);
      return [r * Math.cos(t), r * Math.sin(t)];
    }, [0, 2 * Math.PI]);
  }

  // Nest smaller copies inside the curve traced by the point.
  const outline = rose(1);
  const curves = [outline];
  s.attach(outline, { samples: 720 }).class('outline');
  for (let i = 1; i < 10; i++) {
    const curve = rose(i / 10);
    curves.push(curve);
    s.attach(curve, { width: 1, opacity: 0.5 });
  }

  const P = outline.point(0.55);
  s.attach(P).draggable();
  s.attach(mw.segment([0, 0], P), { dash: true, color: 'var(--geometry-highlight)' });
  s.math`r = \cos(${n}\theta)`;
  s.button('Trace', () => {
    s.play(curves.map(curve => s.draw(curve)), { duration: 2400 });
  }).class('primary');
});
