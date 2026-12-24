MathWidgets.scene('field-lab', s => {
  const mw = MathWidgets;
  s.bounds(-6.5, 6.5, -5, 5, {
    label: 'Vector field around a movable center', maxHeight: 400
  });
  const center = mw.point(0, 0);
  s.attach(center).draggable(0.25);
  const angle = s.play('Angle', {
    max: 360, value: 90, step: 1,
    dial: true, loop: true, duration: 16000,
    format: a => a + '° · ' + flow(a)
  });

  const field = mw.vectorField((x, y) => [x - center.x, y - center.y], { angle });
  s.attach(field, { x: [-11, 11], y: [-12, 12] });

  function flow(angle) {
    if (angle === 0 || angle === 360) return 'Source';
    if (angle === 90 || angle === 270) return 'Vortex';
    if (angle === 180) return 'Sink';
    return angle < 90 || angle > 270 ? 'Spiral out' : 'Spiral in';
  }
});
