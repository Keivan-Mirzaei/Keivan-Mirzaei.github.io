// The examples, the course and the reference point to the same runnable files.
const examples = {
  'theme-lab': ['Calgary theme', 'Themes', "Calgary is built in. To use your own theme, save my-theme.css beside index.html and call s.theme('./my-theme.css')."],
  'counter-lab': ['Style two buttons', 'CSS', 'The ::part(button) rule sets the shape of both buttons. The ::part(primary) rule changes the colour of Add one.'],
  'layout-lab': ['Wave controls', 'Curves', 'Use s.layout() to position the controls beside the wave. The stylesheet sets the sidebar width and button style.'],
  'rose-lab': ['Rose curves', 'Curves', 'Change the frequency and count the petals. How does the pattern change when you switch from an odd number to an even one?'],
  'tangent-lab': ['Tangent lines', 'Calculus', 'Use the right chevron to draw the sine curve and reveal its tangent. Drag P to change the slope.'],
  'integral-lab': ['Signed area', 'Calculus', 'Drag P or play the upper limit. When does the area below the axis cancel the area above it?'],
  'matrix-lab': ['Shear a square', 'Linear algebra', 'Move the shear slider. The arrows show where the two basis vectors land. What happens to the area?'],
  'field-lab': ['Vector field', 'Calculus', 'Drag the center and turn the dial. At 0° the arrows point out and at 180° they point in. How does the vortex change between 90° and 270°?'],
  'space-lab': ['A helix in 3D', '3D', 'Drag to orbit the cylinder, or use the arrow keys. Compare the top and side views as the point travels around the helix.'],
  'transform-lab': ['Transformations', 'Geometry', 'Drag a vertex, then trace the three medians to find their intersection G. What stays fixed when the triangle turns or shrinks?'],
  'manim-demo': ['Two paths', 'Geometry', 'Drag P or change the angle of Q. Press Move both to send P along a straight line and Q around the circle. Try catching P during the move.'],
  'thales-demo': ['Thales’ theorem', 'Geometry', 'Drag C along the semicircle. Press Play, then catch the point as it moves. What happens to the angle at C?'],
  'unit-circle': ['The unit circle', 'Geometry', 'Rotate P around the circle. The horizontal segment shows the cosine and the dashed vertical segment shows the sine.'],
  'bezier-lab': ['Cubic Bézier curves', 'Curves', 'Drag any of the four control points. Play the construction to see how three rounds of interpolation trace the curve.'],
  'descent-lab': ['Gradient descent', 'Calculus', 'Take a step at η = 0.35. Reset, set η to 1.20, and try again. Does the point stay in the same valley?'],
  'gaussian-kl': ['Gaussian KL divergence', 'Probability', 'Drag the peak of the green curve toward the dashed reference. Compare both directions of KL divergence as you change the spread.'],
  'fourier-waves': ['Fourier series', 'Curves', 'Each rotating arrow contributes a sine wave. Press Play and add terms to see the sum approach your chosen signal.'],
  'cups-scene': ['Three cups', 'Puzzles', 'Select two cups and flip them together. Can a sequence of moves turn all three upright?'],
  'shortest-path': ['The shortest path', 'Geometry', 'Drag P to line up A′, P and B, then press Find minimum. Why does this crossing give the shortest route from A to B via the bank?'],
  'mirror-lab': ['Across the mirror', 'Geometry', 'Drag P. Its image Q and the nearest point H follow it. Press Reflect P to swap sides. Which lengths stay equal?']
};

// Everything in a template is ordinary, editable JavaScript.
const starters = {
  blank: ['Blank scene', 'Add your own objects.', '  '],
  point: ['Geometry', 'Drag a point and move its arrow.', `  const mw = MathWidgets;
  const P = mw.point(-1, 0.5);
  const arrow = mw.arrow([0, 0], P);

  s.axes([-2, 2], [-1.5, 1.5], { maxHeight: 320 });
  s.attach(P, { label: 'P' }).draggable();
  s.attach(arrow);
  s.history();`],
  control: ['Slider and formula', 'Keep a circle and its area in sync.', `  const mw = MathWidgets;
  const r = s.slider('Radius', { min: 0.1, max: 2, step: 0.1, value: 1 });
  const disk = mw.circle([0, 0], r);
  const area = () => (Math.PI * disk.radius ** 2).toFixed(2);

  s.bounds(-2, 2, -2, 2);
  s.attach(disk);
  s.math\`A = \\pi r^2 \\approx \${area}\`;`],
  graph: ['Function graph', 'Constrain a point to a curve.', `  const mw = MathWidgets;
  const range = [-2, 2];
  const f = mw.graph(x => x ** 2, range);
  const P = f.point(1);

  s.axes(range, [-1, 4]);
  s.attach(f);
  s.attach(P, { label: 'P' }).draggable();`],
  steps: ['Guided lesson', 'Reveal a curve and a point in two steps.', `  const mw = MathWidgets;
  const range = [-2, 2];
  const f = mw.graph(x => x ** 2, range);
  const P = f.point(1);

  s.axes(range, [-1, 4]);
  s.attach(f);
  s.attach(P, { label: 'P' }).draggable();
  s.step('Draw a parabola', () => s.draw(f));
  s.step('Drag the point', () => s.fadeIn(P));`],
  layout: ['Custom layout', 'Arrange views and controls in rows and columns.', `  const mw = MathWidgets;
  const range = [-2, 2];
  const x = s.slider('Position', { min: -2, max: 2, step: 0.1, value: 1 });
  const f = mw.graph(t => t ** 2, range);
  const P = f.point(x);

  const axes = s.axes(range, [-0.5, 4.5]);
  s.attach(f);
  s.attach(P, { label: 'P' }).draggable();
  s.button('Center', () => { x.value = 0; });
  const formula = s.math('y = x^2');
  s.readout('Height', () => P.y.toFixed(2));
  s.column(s.row(axes, s.controls), formula, s.results);`],
  space: ['3D surface', 'Orbit a saddle and inspect its shape.', `  const saddle = MathWidgets.surface((x, y) => [x, y, x ** 2 - y ** 2], [-1, 1], [-1, 1]);
  const space = s.space({ radius: 1.8 });
  s.attach(saddle, { space, steps: 16 });
  s.button('Reset view', space.reset);`]
};
function sceneCode(tag, body) {
  return `MathWidgets.scene('${tag}', s => {\n${body}\n});\n`;
}
for (const [key, [title, description, body]] of Object.entries(starters)) {
  const id = 'start-' + key;
  examples[id] = [title, 'Template', description];
  sources[id] = sceneCode(id, body);
}

const course = [
  ['First scenes', 'start-point', 'Make a point move'],
  ['First scenes', 'start-control', 'Connect a slider'],
  ['First scenes', 'thales-demo', 'Constrain movement'],
  ['Curves and area', 'start-graph', 'Plot a curve'],
  ['Curves and area', 'integral-lab', 'Measure signed area'],
  ['Curves and area', 'rose-lab', 'Use a parameter'],
  ['Vectors and transformations', 'field-lab', 'Rotate a vector field'],
  ['Vectors and transformations', 'matrix-lab', 'Transform a basis'],
  ['Vectors and transformations', 'space-lab', 'Explore a spatial curve'],
  ['Layout and style', 'layout-lab', 'Arrange the controls'],
  ['Layout and style', 'descent-lab', 'Style individual buttons'],
  ['Layout and style', 'theme-lab', 'Choose a theme'],
  ['Building a lesson', 'shortest-path', 'Reflect a path'],
  ['Building a lesson', 'tangent-lab', 'Reveal an idea in steps'],
  ['Building a lesson', 'start-steps', 'Publish a mini lesson']
];
