MathWidgets.scene('mirror-lab', s => {
  const mw = MathWidgets;
  s.bounds(-2, 2, -1.2, 1.2, {
    label: 'Point and its mirror image', maxHeight: 300
  });
  const mirror = mw.segment([-2, 0], [2, 0]);
  const P = mw.point(-0.65, 1);
  const Q = mw.reflect(P, mirror);
  const H = mw.project(P, mirror);
  s.attach(mirror);
  s.attach(P, { label: 'P' }).draggable();
  s.attach(Q, { label: 'Q', color: 'var(--geometry-highlight, #bd5627)', dy: 16 });
  s.attach(H, { label: 'H', dx: -14 });
  s.attach(mw.segment(P, Q), { dash: true, color: '#63867c' });
  s.attach(mw.angle(P, H, mirror.end), { label: false });

  const height = () => P.distanceTo(H).toFixed(2);
  s.math`PH = HQ = \frac{PQ}{2} \approx ${height}`;

  s.button('Reflect P', () => s.play(s.viewOf(P).reflect(mirror)));
  s.history();
});
