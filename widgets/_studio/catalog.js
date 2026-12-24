// The editor and the searchable reference share these signatures and examples.
// Keep the most useful starting points first for an unfiltered "s." menu.
const widgetCatalog = (() => {
  const entries = [];
  function add(type, receiver, rows) {
    for (const [call, description, example, returns = ''] of rows) {
      entries.push({
        type, name: call.split('(')[0], signature: receiver + '.' + call,
        description, example, returns, property: !call.includes('(')
      });
    }
  }

  add('scene', 's', [
    ['attach(object, options)', 'Draw a mathematical object and return its view. Pass several objects without options to draw them together and return their views in order.', "s.attach(P, { label: 'P' }).draggable()", 'drawing'],
    ['viewOf(object)', 'Look up the view of an attached object in this scene. Returns undefined before attachment or after detachment.', "s.viewOf(P).color('teal')", 'drawing'],
    ['detach(...objects)', 'Remove drawings from this scene. You can keep using the mathematical objects and attach them again.', 's.detach(P, edge)'],
    ['axes(xRange, yRange, options)', 'Draw coordinate axes. Set grid or customize ticks and labels with x and y options. Set legend to "top", "direct", "live" or false.', 'const axes = s.axes([-5, 5], [-2, 2])', 'axes'],
    ['slider(label, options)', 'Pass min, max, step and value, then read .value. Set dial: true for a circular slider.', "const k = s.slider('Scale', { min: 0, max: 3, value: 1 })", 'slider'],
    ['math(source, options)', 'Typeset a formula. Use backticks for TeX commands and interpolate a binding or function for live values.', 's.math`x^2 = ${() => x.value ** 2}`', 'formula'],
    ['button(label, action)', 'Run a function when the button is pressed.', "s.button('Move', () => s.play(s.viewOf(P).moveTo([1, 0])))", 'button'],
    ['play(...moves, timing)', 'Animate moves together. A label and options create a playback slider. Use dial: true for a circle and loop: true to repeat.', 's.play(s.viewOf(P).moveTo([1, 0]), { duration: 800 })', 'promise'],
    ['step(label, build, timing)', 'Add a presentation step. Return a move or an array of moves from the function.', "s.step('Draw the curve', () => s.draw(f))", 'steps'],
    ['history(options)', 'Add Undo, Redo and Reset. Set controls to false for a custom interface.', 'const history = s.history()', 'history'],
    ['bounds(xMin, xMax, yMin, yMax, options)', 'Set the drawing area in math coordinates. The last argument can be a description.', "s.bounds(-3, 3, -2, 2, 'Triangle ABC')"],
    ['label(text, at, options)', 'Place text at a point. Pass a function for text that changes and use dx and dy for pixel offsets.', "s.label('Center', [0, 0], { dy: 16 })", 'mark'],
    ['bringToFront(...objects)', 'Bring drawings to the front within their view, keeping their relative order.', 's.bringToFront(A, P)'],
    ['sendToBack(...objects)', 'Place drawings behind the others within their view.', 's.sendToBack(T)'],
    ['moveForward(...objects)', 'Move drawings one position toward the front.', 's.moveForward(edge)'],
    ['moveBackward(...objects)', 'Move drawings one position toward the back.', 's.moveBackward(edge)'],
    ['placeAbove(object, reference)', 'Put a drawing immediately in front of another in the same view.', 's.placeAbove(P, edge)'],
    ['placeBelow(object, reference)', 'Put a drawing immediately behind another in the same view.', 's.placeBelow(T, edge)'],
    ['space(options)', 'Create an orbitable 3D view. Drag or use the arrow keys to turn it.', 'const view = s.space({ radius: 2, elevation: 25 })', 'space'],
    ['state(initial, options)', 'Remember a value between edits. Set .value directly or animate a number with .to().', 'const t = s.state(0)', 'binding'],
    ['readout(label, value)', 'Pass a control or state directly. For a calculation, use a function such as () => side.value ** 2.', "s.readout('Count', count)", 'element'],
    ['toggle(label, initial)', 'Add a switch and read its boolean .value.', "const guides = s.toggle('Show guides', true)", 'control'],
    ['select(label, choices, initial)', 'Add a menu of strings. To select visual objects, pass a row and { limit } instead.', "const mode = s.select('Curve', ['Sine', 'Cosine'])", 'control'],
    ['choice(label, choices, initial)', 'Show options side by side. Read the selected string with .value. The first option is selected by default.', "const rule = s.choice('Heights', ['Lower sum', 'Upper sum'])", 'control'],
    ['group(...items)', 'Transform free points together, or arrange visual elements in a group.', 'const vertices = s.group(A, B, C)', 'group'],
    ['draw(shape, timing)', 'Create a stroke animation for a segment, curve, path, circle or polygon.', 's.play(s.draw(edge))', 'move'],
    ['fadeIn(object, timing)', 'Animate a mark or formula into view.', 's.play(s.fadeIn(P))', 'move'],
    ['fadeOut(object, timing)', 'Animate a mark or formula out of view.', 's.play(s.fadeOut(P))', 'move'],
    ['show(...objects)', 'Reveal hidden objects immediately.', 's.show(A, B)'],
    ['hide(...objects)', 'Hide marks or formulas until they are needed.', 's.hide(P, edge)'],
    ['sequence(...steps)', 'Play successive moves. Put parallel moves in an array and use s.wait() to pause.', 's.sequence(s.viewOf(P).moveBy([1, 0]), s.wait(300), s.viewOf(P).moveBy([-1, 0]))', 'promise'],
    ['wait(milliseconds)', 'Add a pause to a sequence. One second is 1000 milliseconds.', 's.sequence(s.draw(edge), s.wait(500), s.fadeIn(P))', 'move'],
    ['stop()', 'Interrupt scene motion and playback at the current position.', "s.button('Stop', () => s.stop())"],
    ['playing', 'Read whether the scene is animating.', 'button.enabledWhen(() => !s.playing)', 'boolean'],
    ['steps', 'Access the controls and position of the current presentation.', 's.steps.next()', 'steps'],
    ['plot(options)', 'Create a chart with independent x and y scales. Two or more labeled curves add a top legend. Use legend: "direct" for end labels or legend: "live", at: x for values.', 'const plot = s.plot({ x: [-3, 3], y: [-1, 1] })', 'plot'],
    ['theme(name)', "Calgary is built in and works offline. Load CSS relative to the HTML page. In Studio, press Run and choose the CSS file. Use s.theme() to read the theme or s.theme('calgary') to restore the default.", "s.theme('./my-theme.css')"],
    ['layout({ controls, formula, results })', 'Place controls and results at the top, bottom, left or right. Place the formula at the top or bottom of the figure. All three settings are optional.', "s.layout({ controls: 'right', formula: 'top', results: 'bottom' })"],
    ['row(...items)', 'Lay out items side by side. To repeat a design, use s.row(count, make), as in s.row(3, i => new Cup(i + 1)).', 's.row(s.views, s.controls)', 'row'],
    ['column(...items)', 'Stack items in order, including nested rows and columns. To repeat a design, use s.column(count, make).', 's.column(s.row(axes, s.controls), formula, s.results)', 'row'],
    ['views', 'Use the drawings, plots, formulas and custom views as one item in a layout.', 's.column(s.controls, s.views)', 'element'],
    ['controls', 'Move the controls together. Pass individual sliders or buttons for finer placement.', 's.row(s.controls, s.views)', 'element'],
    ['results', 'Place the readouts together in a row or column.', 's.column(s.views, s.results, s.controls)', 'element'],
    ['grid(rows, columns, make)', 'Arrange visual objects in a grid. A single options object creates an interactive board.', 's.grid(2, 3, (r, c) => new Tile(r, c))', 'row'],
    ['view(element, update)', 'Place a custom DOM or canvas element in the scene and optionally redraw on changes.', "s.view(document.createElement('canvas'))", 'element'],
    ['watch(update)', 'Run a function now and after changes. The return value stops the subscription.', 's.watch(() => { caption.textContent = t.value })'],
    ['act(update)', 'Batch changes into a single redraw and input event.', 's.act(() => { x.value = 0; y.value = 1 })'],
    ['onRestore(callback)', 'React after Undo, Redo or Reset. The function receives the action name.', 's.onRestore(() => picks.clear())'],
    ['onConnect(start)', 'Start work when the widget connects. Return a function to clean up on disconnect.', 's.onConnect(() => () => s.stop())'],
    ['expose(value)', 'Share a control, state or calculated result with a page or MathSlides widget block.', 's.expose(() => ({ x: P.x, y: P.y }))'],
    ['params', 'Read values supplied by the embedding page or slide.', 'const x = s.state(s.params.start ?? 0)'],
    ['host', 'Access the custom element that owns this scene.', "s.host.setAttribute('aria-label', 'Geometry explorer')"]
  ]);

  add('library', 'MathWidgets', [
    ['point(x, y)', 'Create a point from coordinates or a pair. Pass a function for a derived position. Set its label and enable dragging when attaching it.', 'const P = MathWidgets.point(0, 1)', 'point'],
    ['segment(A, B)', 'Connect two positions. Use the segment to construct more points or measure its length.', 'const edge = MathWidgets.segment(A, B)', 'segment'],
    ['arrow(A, B)', 'Create a directed segment from one position to another.', 'const arrow = MathWidgets.arrow([0, 0], P)', 'arrow'],
    ['circle(center, radius)', 'Define a circle. Without arguments this gives the unit circle.', 'const ring = MathWidgets.circle([0, 0], 1)', 'circle'],
    ['semicircle(left, right)', 'Define a semicircle by its diameter. The default endpoints are (−1, 0) and (1, 0).', 'const arc = MathWidgets.semicircle(A, B)', 'arc'],
    ['triangle(A, B, C)', 'Make a triangle with three live vertices and sides.', 'const T = MathWidgets.triangle(A, B, C)', 'triangle'],
    ['angle(A, vertex, B)', 'Measure the smaller angle between the two rays at a vertex.', 'const angle = MathWidgets.angle(A, C, B)', 'angle'],
    ['path(points)', 'Join points in order. Use null for a break or a callback for a changing list.', 'const path = MathWidgets.path([A, P, B])', 'path'],
    ['polygon(points)', 'Close a path of moving vertices to form a polygon.', 'const shape = MathWidgets.polygon([A, B, C, D])', 'polygon'],
    ['midpoint(A, B)', 'Construct a point halfway between two positions.', 'const M = MathWidgets.midpoint(A, B)', 'derivedPoint'],
    ['lerp(A, B, t)', 'Construct a point a fraction t of the way from A to B. A slider can supply t.', 'const M = MathWidgets.lerp(A, B, 0.25)', 'derivedPoint'],
    ['distance(A, B)', 'Measure the current distance between two positions.', 'const length = MathWidgets.distance(A, B)', 'number'],
    ['project(P, segment)', 'Find the nearest point on a segment, including its endpoints.', 'const H = MathWidgets.project(P, edge)', 'derivedPoint'],
    ['reflect(P, segment)', 'Construct a live mirror image across the line through a segment.', 'const Q = MathWidgets.reflect(P, edge)', 'derivedPoint'],
    ['intersection(first, second)', 'Find the crossing of two segments. Its drawing disappears when there is no crossing.', 'const X = MathWidgets.intersection(edge, guide)', 'derivedPoint'],
    ['rotate(P, center, degrees)', 'Construct a rotated copy of a position. Positive angles turn counterclockwise.', 'const Q = MathWidgets.rotate(P, [0, 0], 90)', 'derivedPoint'],
    ['graph(fn, range)', 'Define a function graph with a domain. Choose the visible window with s.axes or attach to a plot.', 'const f = MathWidgets.graph(Math.sin, [-4, 4])', 'graph'],
    ['parametric(fn, range)', 'Define a curve from a function returning an [x, y] pair.', 'const path = MathWidgets.parametric(t => [Math.cos(t), Math.sin(t)], [0, 2 * Math.PI])', 'parametric'],
    ['vector(x, y)', 'Create a vector from components or a live pair. Specify a tail with the from option when drawing it.', 'const v = MathWidgets.vector(2, 1)', 'vector'],
    ['vectorField(fn, options)', 'Return [dx, dy] at each (x, y). Set angle in degrees to rotate the field. Choose the grid spacing when attaching it.', 'const field = MathWidgets.vectorField((x, y) => [-y, x])', 'vectorField'],
    ['matrix(rows)', 'Create a two-by-two matrix. Use its transformations with or without displaying its entries.', 'const M = MathWidgets.matrix([[1, 1], [0, 1]])', 'matrix'],
    ['point3d(x, y, z)', 'Define a point in space by coordinates or a triple.', 'const P = MathWidgets.point3d(0, 1, 1)', 'point3d'],
    ['vector3d(x, y, z)', 'Create a three-dimensional vector from components or a triple.', 'const v = MathWidgets.vector3d(1, 0, 1)', 'vector3d'],
    ['parametric3d(fn, range)', 'Define a spatial curve from a function returning [x, y, z].', 'const helix = MathWidgets.parametric3d(t => [Math.cos(t), Math.sin(t), t / 8], [0, 8])', 'parametric3d'],
    ['surface(fn, uRange, vRange)', 'Create a surface from a function of two parameters. Choose a camera and sampling density when attaching it.', 'const saddle = MathWidgets.surface((u, v) => [u, v, u * v], [-1, 1], [-1, 1])', 'surface'],
    ['rectangles(boxes)', 'Define boxes as [x0, y0, x1, y1] for a compact plot.', 'const bars = MathWidgets.rectangles([[0, 0, 1, 2]])', 'rectangles'],
    ['state(initial)', 'Share a writable value across constructions and scenes.', 'const radius = MathWidgets.state(1)', 'mathState'],
    ['batch(update)', 'Make several changes before refreshing all affected drawings.', 'MathWidgets.batch(() => { A.set(0, 1); B.set(2, 3); })'],
    ['scene(tag, setup)', 'Register a scene for a custom element with a hyphenated name.', "MathWidgets.scene('point-lab', s => { s.attach(MathWidgets.point(0, 1)); })"],
    ['defineWidget(tag, setup)', 'Register a custom view or board with controls.', "MathWidgets.defineWidget('count-lab', w => { w.readout('Count', 0); })"],
    ['inlineMath(source)', 'Convert a formula to an inline MathML element.', "const formula = MathWidgets.inlineMath('x^2')"]
  ]);
  add('mathState', 'radius', [['value', 'Read or change a shared value.', 'radius.value = 2']]);
  for (const type of ['graph', 'parametric']) {
    add(type, 'f', [
      ['point(t)', 'Make a point on this curve at parameter t. Supply a binding to link it to a slider.', 'const P = f.point(1)', 'curvePoint'],
      ['tangent(P)', 'Construct the tangent at a point or parameter. Its slope follows the point.', 'const tangent = f.tangent(P)', 'tangent']
    ]);
  }
  for (const type of ['graph', 'parametric', 'parametric3d']) {
    add(type, 'f', [
      ['range', 'Read the parameter interval.', 'const [start, end] = f.range'],
      ['evaluate(t)', 'Evaluate the function at a parameter, independently of the drawing.', 'const value = f.evaluate(0.5)']
    ]);
  }
  add('graph', 'f', [
    ['integral(a, b, options)', 'Construct a signed integral. Attach it to shade the region between the graph and the x-axis.', 'const area = f.integral(0, 1)', 'integral']
  ]);
  add('tangent', 'tangent', [
    ['slope', 'Read the current slope at the point of tangency.', "s.readout('Slope', () => tangent.slope.toFixed(2))", 'number'],
    ['evaluate(x)', 'Evaluate the tangent line at x.', 'const height = tangent.evaluate(1)', 'number']
  ]);
  add('integral', 'area', [['value', 'Read the current signed integral.', "s.readout('Integral', () => area.value.toFixed(3))", 'number']]);
  add('segment', 'edge', [['point(t)', 'Define a point a fraction t along the segment, between 0 and 1.', 'const P = edge.point(0.5)', 'segmentPoint']]);
  for (const type of ['segment', 'arrow']) {
    add(type, 'edge', [
      ['start', 'Read the first endpoint.', 'const A = edge.start', 'derivedPoint'],
      ['end', 'Read the second endpoint.', 'const B = edge.end', 'derivedPoint'],
      ['length', 'Measure the length between the endpoints.', 'const length = edge.length', 'number'],
      ['midpoint()', 'Construct a live midpoint.', 'const M = edge.midpoint()', 'derivedPoint']
    ]);
  }
  for (const type of ['triangle', 'polygon']) {
    add(type, 'shape', [
      ['area', 'Read the unsigned area.', 'const area = shape.area', 'number'],
      ['perimeter', 'Measure the sum of the side lengths.', 'const perimeter = shape.perimeter', 'number'],
      ['vertices', 'Reuse the vertices as live points.', 'const first = shape.vertices[0]', 'vertices'],
      ['sides', 'Reuse each edge as a segment. Triangle side i is opposite vertex i.', 'const edge = shape.sides[0]', 'sides']
    ]);
  }
  for (const type of ['triangle', 'polygon', 'path']) {
    add(type, 'shape', [['points', 'Read the current list of coordinate pairs.', 'const coordinates = shape.points']]);
  }
  add('triangle', 'T', [['centroid()', 'Construct the common point of the three medians.', 'const G = T.centroid()', 'derivedPoint']]);
  add('rectangles', 'bars', [['boxes', 'Read the current corners of each rectangle.', 'const boxes = bars.boxes']]);
  for (const type of ['circle', 'arc']) {
    add(type, 'ring', [
      ['point(degrees)', 'Make a point at an angle in degrees. Supply a binding to link it to a slider.', 'const P = ring.point(45)', 'arcPoint'],
      ['center', 'Read the center as a point.', 'const O = ring.center', 'derivedPoint'],
      ['radius', 'Read the current radius.', 'const r = ring.radius', 'number'],
      ['evaluate(degrees)', 'Read the coordinates at a given angle.', 'const xy = ring.evaluate(45)']
    ]);
  }
  add('arc', 'arc', [
    ['left', 'Read the first endpoint of the diameter.', 'const A = arc.left', 'derivedPoint'],
    ['right', 'Read the second endpoint of the diameter.', 'const B = arc.right', 'derivedPoint']
  ]);
  add('angle', 'angle', [['degrees', 'Read the current angle in degrees.', "s.readout('Angle', () => angle.degrees)", 'number']]);
  for (const type of ['point', 'derivedPoint', 'segmentPoint', 'arcPoint', 'curvePoint', 'point3d']) {
    add(type, 'P', [
      ['x', 'Read the current horizontal coordinate.', "s.readout('Horizontal', () => P.x)", 'number'],
      ['y', 'Read the current vertical coordinate.', "s.readout('Vertical', () => P.y)", 'number'],
      ['distanceTo(other)', 'Measure the current distance to a second position.', 'const length = P.distanceTo(Q)', 'number']
    ]);
  }
  add('point', 'P', [['set(x, y)', 'Update both coordinates of a free point together.', 'P.set(1, 2)', 'point']]);
  add('point3d', 'P', [
    ['z', 'Read the third coordinate.', 'const z = P.z', 'number'],
    ['set(x, y, z)', 'Update all three coordinates of a free point together.', 'P.set(1, 2, 3)', 'point3d']
  ]);
  add('curvePoint', 'P', [['parameter', 'Read the current graph or curve parameter.', 'const t = P.parameter', 'number']]);
  add('segmentPoint', 'P', [['fraction', 'Read the current fraction along the segment.', 'const t = P.fraction', 'number']]);
  add('arcPoint', 'P', [['degrees', 'Read the current angle on the circle or semicircle.', 'const angle = P.degrees', 'number']]);
  const drawings = ['drawing', 'pointView', 'curvePointView', 'segmentPointView', 'arcPointView'];
  for (const type of drawings) {
    if (type !== 'drawing') add(type, 'view', [
      ['draggable(step)', 'Enable dragging and arrow-key movement for a writable point or parameter.', 's.viewOf(P).draggable()', type]
    ]);
    add(type, 'view', [
      ['color(value)', 'Set the drawing color in this scene.', "s.viewOf(P).color('teal')", type],
      ['dashed(pattern)', 'Pass a dash pattern or false to restore a solid stroke.', 's.viewOf(edge).dashed()', type],
      ['hide()', 'Hide this drawing until you show it again.', 's.viewOf(edge).hide()', type],
      ['show()', 'Reveal this drawing.', 's.viewOf(edge).show()', type],
      ['element', 'Access the first DOM element in the drawing.', 'const node = s.viewOf(P).element'],
      ['elements', 'Access all DOM elements in the drawing.', 'const nodes = s.viewOf(P).elements']
    ]);
  }
  add('curvePointView', 'view', [['moveTo(t, timing)', 'Slide along the curve to the requested parameter.', 's.play(s.viewOf(P).moveTo(1))', 'move']]);
  add('segmentPointView', 'view', [['moveTo(target, timing)', 'Slide to the nearest point on the segment to a target position.', 's.play(s.viewOf(P).moveTo([1, 0]))', 'move']]);
  add('arcPointView', 'view', [['rotate(degrees, timing)', 'Rotate a point on its circle or semicircle within the angle limits.', 's.play(s.viewOf(P).rotate(45))', 'move']]);
  for (const type of ['pointView', 'group']) {
    const name = type === 'pointView' ? 's.viewOf(P)' : 'vertices';
    const center = type === 'pointView' ? 'origin' : 'centroid';
    add(type, name, [
      ['moveTo(target, timing)', 'Move to a point or coordinate pair. A group moves its center to the target.', `s.play(${name}.moveTo([0, 1]))`, 'move'],
      ['moveBy(offset, timing)', 'Translate by a coordinate pair relative to the current position.', `s.play(${name}.moveBy([1, 0]))`, 'move'],
      ['rotate(degrees, options)', 'Rotate about the ' + center + ' or provide an about option.', `s.play(${name}.rotate(90))`, 'move'],
      ['scale(factor, options)', 'Scale about the ' + center + ' or provide an about option.', `s.play(${name}.scale(0.5))`, 'move'],
      ['reflect(segment, timing)', 'Move across the line defined by a mirror segment.', `s.play(${name}.reflect(mirror))`, 'move'],
      ['transform(matrix, options)', 'Animate a two-by-two matrix transformation about the origin or a chosen center.', `s.play(${name}.transform(M))`, 'move']
    ]);
  }
  for (const type of ['vector', 'vector3d']) {
    add(type, 'v', [
      ['x', 'Read the horizontal component.', "s.readout('Horizontal', () => v.x)", 'number'],
      ['y', 'Read the vertical component.', "s.readout('Vertical', () => v.y)", 'number'],
      ['length', 'Read the Euclidean length.', "s.readout('Length', () => v.length)", 'number'],
      ['dot(other)', 'Compute a dot product with another vector.', 'const product = v.dot(u)', 'number']
    ]);
  }
  add('vector3d', 'v', [['z', 'Read the third component.', 'const z = v.z', 'number']]);
  add('vectorField', 'field', [['evaluate(x, y)', 'Read the two components of the field at a position.', 'const [dx, dy] = field.evaluate(1, 2)']]);
  add('surface', 'surface', [
    ['uRange', 'Read the interval for the first parameter.', 'const [u0, u1] = surface.uRange'],
    ['vRange', 'Read the interval for the second parameter.', 'const [v0, v1] = surface.vRange'],
    ['evaluate(u, v)', 'Read the coordinates at a pair of parameters.', 'const [x, y, z] = surface.evaluate(0, 0)']
  ]);
  add('matrix', 'M', [
    ['apply(v)', 'Apply the matrix to a vector or a position. The resulting vector or point stays live.', 'const Q = M.apply(P)', 'derivedPoint'],
    ['det', 'Read the signed determinant.', "s.readout('Determinant', () => M.det)", 'number'],
    ['rows', 'Read the current entries as two rows of numbers.', 'const [[a, b], [c, d]] = M.rows']
  ]);
  add('space', 'view', [
    ['orbit(azimuth, elevation, timing)', 'Turn the camera to the given angles in degrees.', 's.play(view.orbit(45, 30))', 'move'],
    ['azimuth', 'Read the horizontal camera angle in degrees.', "s.readout('Azimuth', () => view.azimuth)", 'number'],
    ['elevation', 'Read the vertical camera angle in degrees.', "s.readout('Elevation', () => view.elevation)", 'number'],
    ['reset()', 'Restore the original view.', "s.button('Reset camera', () => view.reset())"]
  ]);
  for (const type of ['plot', 'axes', 'space']) {
    add(type, type, [['element', 'Access the complete view for layout.', 'const svg = ' + type + '.element']]);
  }
  add('button', 'button', [['enabledWhen(condition)', 'Enable this button while a toggle is on or a function returns true.', 'button.enabledWhen(() => !s.playing)', 'button']]);
  add('control', 'control', [['value', 'Read or change the selected value.', 'const choice = control.value']]);
  const binding = [
    ['value', 'Read or set the current value.', 'x.value = 1'],
    ['to(target, timing)', 'Animate a numeric value to a destination.', 's.play(x.to(1), { duration: 750 })', 'move'],
    ['by(delta, timing)', 'Animate a relative change.', 's.play(x.by(1))', 'move'],
    ['target', 'Read the destination of a move or the current value while idle.', 'const end = x.target'],
    ['playing', 'Read whether this binding is moving.', 'const moving = x.playing', 'boolean'],
    ['stop()', 'Stop at the current value.', 'x.stop()']
  ];
  add('binding', 'x', binding);
  add('slider', 'x', binding);
  add('selection', 'picks', [
    ['has(item)', 'Test whether an item is selected.', 'const chosen = picks.has(row[0])', 'boolean'],
    ['length', 'Count the selected items.', 'const count = picks.length', 'number'],
    ['map(fn)', 'Apply a function to each selected item.', 'const labels = picks.map(item => item.label)'],
    ['clear(options)', 'Deselect all items. Pass { focus: true } to focus the first one.', 'picks.clear()']
  ]);
  add('steps', 's.steps', [
    ['layout(mode)', 'Choose "counter" (default), "dots" or "names" during setup.', "s.steps.layout('dots')", 'steps'],
    ['goTo(n)', 'Jump to step n, skipping intermediate animations. Use 0 to reset.', 's.steps.goTo(2)', 'promise'],
    ['next()', 'Advance the presentation by one step.', 's.steps.next()', 'promise'],
    ['back()', 'Return to the previous step.', 's.steps.back()'],
    ['reset()', 'Return to the start of the presentation.', 's.steps.reset()'],
    ['index', 'Read the current step index.', 'const current = s.steps.index', 'number'],
    ['length', 'Count the registered steps.', 'const count = s.steps.length', 'number']
  ]);
  add('history', 'history', [
    ['undo()', 'Restore the state before the last edit.', 'history.undo()'],
    ['redo()', 'Reapply an undone edit.', 'history.redo()'],
    ['reset()', 'Restore the initial tracked state.', 'history.reset()'],
    ['canUndo', 'Read whether there is an edit to undo.', 'const available = history.canUndo', 'boolean'],
    ['canRedo', 'Read whether there is an edit to redo.', 'const available = history.canRedo', 'boolean']
  ]);
  // The reference groups identical signatures. Each completion keeps the
  // original receiver so the next dot offers its own methods again.
  for (const type of [
    'button', 'slider', 'control', 'element', 'formula', 'row', 'group', 'steps', 'history',
    'axes', 'space', 'plot', 'mark', ...drawings
  ]) {
    add(type, 'element', [
      ['class(name, ...names)', 'Give a visual element one or more CSS part names. Style it with ::part(primary) in CSS. The same object is returned for chaining.', "s.button('Add one', addOne).class('primary')", type]
    ]);
  }
  return entries;
})();
