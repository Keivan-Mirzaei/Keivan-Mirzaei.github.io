MathWidgets.scene('matrix-lab', s => {
  const mw = MathWidgets;
  s.axes([-2.5, 2.5], [-1.5, 1.5], {
    label: 'A square and its image under a shear', maxHeight: 260
  });
  const k = s.play('Shear $k$', {
    min: -1.25, max: 1.25, step: 0.01, value: 0.8
  });
  const M = mw.matrix([[1, k], [0, 1]]);
  s.attach(M, { label: 'M' });

  // The dashed square stays still. Its image follows k.
  const square = mw.polygon([[-1, -1], [1, -1], [1, 1], [-1, 1]]);
  const image = mw.polygon(square.vertices.map(p => M.apply(p)));
  s.attach(square, { dash: true, color: 'var(--geometry-guide)', fill: 'none' });
  s.attach(image);

  // The columns of M are the images of the two basis vectors.
  s.attach(M.apply(mw.vector(1, 0)), { color: 'var(--widget-secondary)' });
  s.attach(M.apply(mw.vector(0, 1)), { color: 'var(--geometry-highlight)' });
  s.readout('Determinant', () => M.det);
  s.readout('Area', () => square.area * Math.abs(M.det));
});
