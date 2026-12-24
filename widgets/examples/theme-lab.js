MathWidgets.scene('theme-lab', s => {
  const mw = MathWidgets;
  s.theme('calgary');

  const start = 0.75;
  const x = s.slider('Half-width', { min: 0, max: 2, value: start });

  s.math('y = 2 - x^2 / 2');
  const range = [-2.3, 2.3];
  s.axes(range, [-0.3, 2.35], {
    label: 'Rectangle under a parabola', maxHeight: 248
  });
  const curve = mw.graph(x => 2 - x ** 2 / 2, range);
  const P = curve.point(x);
  const rectangle = mw.polygon(() => [
    [-P.x, 0], [P.x, 0],
    [P.x, P.y], [-P.x, P.y]
  ]);
  s.attach(curve);
  s.attach(P, { label: 'P' }).draggable();
  s.attach(rectangle);

  // The area 4x - x³ is largest at x = 2 / √3.
  s.button('Find maximum', () =>
    s.play(x.to(2 / Math.sqrt(3)))
  ).class('primary');
  s.button('Reset', () => { x.value = start; }).class('reset');

  s.readout('Width', () => (2 * P.x).toFixed(2));
  s.readout('Height', () => P.y.toFixed(2));
  s.readout('Area', () => rectangle.area.toFixed(2));
});
