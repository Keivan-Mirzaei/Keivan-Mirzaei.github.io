MathWidgets.scene('transform-lab', s => {
  const mw = MathWidgets;
  s.bounds(-1.8, 1.8, -1.55, 1.55, 'Triangle and its three medians');
  const A = mw.point(-1.3, -0.6);
  const B = mw.point(1.05, -0.45);
  const C = mw.point(0.25, 1.05);
  const triangle = mw.triangle(A, B, C);
  for (const [label, vertex] of Object.entries({ A, B, C })) {
    s.attach(vertex, { label }).draggable();
  }
  const vertices = s.group(A, B, C);
  s.attach(triangle);

  // Each median joins a vertex to the midpoint of its opposite side.
  const lines = triangle.sides.map((side, i) => {
    const middle = side.midpoint();
    const line = mw.segment(triangle.vertices[i], middle);
    const color = 'var(--widget-secondary)';
    s.attach(middle, { color, radius: 4 });
    s.attach(line, { color, width: 1.6 });
    return line;
  });
  const G = triangle.centroid();
  s.attach(G, { label: 'G', color: 'var(--geometry-highlight)', radius: 6 });

  s.button('Trace medians', () => s.sequence(
    s.fadeOut(G, { duration: 180 }),
    [...lines.map(line => s.draw(line)), { duration: 650, stagger: 260 }],
    s.wait(200),
    s.fadeIn(G)
  )).enabledWhen(() => !s.playing);

  s.button('Rotate 90°', () => s.play(
    vertices.rotate(90), { duration: 1050 }
  )).enabledWhen(() => !s.playing);

  s.button('Shrink and return', () => s.sequence(
    vertices.scale(0.5, { duration: 700 }),
    s.wait(350),
    vertices.scale(2, { duration: 700 })
  )).enabledWhen(() => !s.playing);

  s.history();
  const print = n => Number(n.toFixed(2));
  s.readout('Centroid $G$', () => '(' + print(G.x) + ', ' + print(G.y) + ')');
  s.readout('Length $AB$', () => A.distanceTo(B).toFixed(2));
});
