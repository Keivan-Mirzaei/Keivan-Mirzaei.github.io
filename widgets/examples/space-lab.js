MathWidgets.scene('space-lab', s => {
  const mw = MathWidgets;
  const view = s.space({
    label: 'A helix on a cylinder', radius: 1.65, maxHeight: 330, axisLabels: true
  });
  const turns = s.play('Turns', {
    min: 0, max: 2, value: 1.4, step: 0.01, duration: 7000
  });

  // A circular cross section rising by one unit per turn.
  const ring = (t, z) => [
    Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t), z
  ];
  const helix = t => ring(t, t - 1);
  const cylinder = mw.surface(ring, [0, 1], [-1, 1]);
  const curve = mw.parametric3d(helix, [0, 2]);
  const radius = mw.vector3d(() => ring(turns.value, 0));
  const P = mw.point3d(() => curve.evaluate(turns.value));
  s.attach(cylinder, { space: view });
  s.attach(curve, { space: view });
  s.attach(radius, {
    space: view, from: () => [0, 0, turns.value - 1], color: 'var(--geometry-highlight)'
  });
  s.attach(P, { space: view, label: 'P' });

  s.button('Top view', () => s.play(view.orbit(-90, 90)));
  s.button('Side view', () => s.play(view.orbit(-90, 0)));
  s.button('Reset view', view.reset);
});
