import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

// These scripts are included inline so the studio also works from file://.
const files = ['files.js', 'catalog.js', 'assist.js'].map(name =>
  readFileSync(new URL('../widgets/_studio/' + name, import.meta.url), 'utf8'));
const helpers = new Script(files.join('\n') +
  '\n;({ widgetCatalog, assistContext, assistEdit, suggestFix, setupAssistant })');
const { widgetCatalog, assistContext, assistEdit, suggestFix } = helpers.runInNewContext();
const methods = source => Array.from(assistContext(source).options, option => option.name);

test('the editor and reference share unique, complete member entries with valid JavaScript examples', () => {
  const keys = new Set();
  for (const entry of widgetCatalog) {
    const key = entry.type + '.' + entry.name;
    assert.ok(!keys.has(key), key);
    keys.add(key);
    assert.ok(entry.signature.includes('.' + entry.name));
    assert.equal(entry.property, !entry.signature.includes('('));
    assert.ok(entry.description && entry.example);
    assert.doesNotThrow(() => new Script(entry.example), key);
  }
  for (const method of ['attach', 'viewOf', 'detach', 'slider', 'math', 'axes', 'step', 'space',
    'bringToFront', 'sendToBack', 'moveForward', 'moveBackward', 'placeAbove', 'placeBelow']) {
    assert.ok(methods('s.').includes(method), method);
  }
  for (const name of ['point', 'vector', 'matrix', 'segment', 'surface', 'graph', 'rectangles']) {
    assert.ok(methods('MathWidgets.').includes(name), name);
    assert.ok(!methods('s.').includes(name), name);
  }
  assert.deepEqual(methods('s.steps.ne'), ['next']);
});

test('suggestions follow named scenes, assignments, nested callbacks and chained receivers', () => {
  const graph = "const mw = MathWidgets;\nmw.scene('demo-graph', (diagram) => {\n" +
    "const grid = diagram.axes([-4, 4], [-1, 1], { x: { label: '(t)' } });\n" +
    'const f = mw.graph(x => Math.sin(x), [-4, 4]);\n';
  assert.deepEqual(methods(graph + 'grid.'), ['element', 'class']);
  assert.deepEqual(methods(graph + 'f.'), ['point', 'tangent', 'range', 'evaluate', 'integral']);
  assert.deepEqual(methods(graph + 'f.point(1).dr'), []);
  assert.deepEqual(methods(graph + 'f.point(1).pa'), ['parameter']);
  assert.deepEqual(methods(graph + 'diagram.attach(f.point(1)).dr'), ['draggable']);
  assert.deepEqual(methods(graph + 'const P = f.point(1); diagram.viewOf(P).mo'), ['moveTo']);
  assert.deepEqual(methods(graph + 'f.tangent(P).'), ['slope', 'evaluate']);
  assert.deepEqual(methods(graph + 'f.integral(0, x).'), ['value']);
  assert.deepEqual(methods(graph + 'diagram.attach(mw.circle().point(45)).ro'), ['rotate']);
  assert.deepEqual(methods(graph + 'mw.matrix([[1, 2], [3, 4]]).a'), ['apply']);
  assert.deepEqual(methods('s.space().or'), ['orbit']);
  assert.deepEqual(methods("const θ = s.slider('Angle', { value: 1 }); θ.v"), ['value']);
  assert.deepEqual(methods('const x = s.state(0), y = s.state(1); y.v'), ['value']);
  assert.deepEqual(methods("let P; P = MathWidgets.point(1, 2); P.di"), ['distanceTo']);
  assert.equal(assistContext(graph + "diagram.step('Draw', () => diagram.draw(").hint.name, 'draw');
  assert.equal(assistContext(graph + "diagram.step('Draw', () => diagram.draw(f)").hint.name, 'step');
});

test('nested constructions and views keep their own capabilities', () => {
  const source = 'const mw = MathWidgets, T = mw.triangle(A, B, C); const Q = mw.point(1, 2); ';
  assert.deepEqual(methods(source + 'T.sides[0].mi'), ['midpoint']);
  assert.deepEqual(methods(source + 'T.sides[0].midpoint().di'), ['distanceTo']);
  assert.deepEqual(methods(source + 'T.vertices[0].di'), ['distanceTo']);
  assert.deepEqual(methods(source + 'T.centroid().se'), []);
  assert.deepEqual(methods(source + 's.attach(T.sides[0].point(0.5)).mo'), ['moveTo']);
  assert.deepEqual(methods(source + 's.attach(Q, { label: "P", dx: 3 }).mo'), ['moveTo', 'moveBy']);
  assert.deepEqual(methods(source + 's.attach(Q, { plot, label: "P" }).dr'), []);
  assert.deepEqual(methods(source + 's.attach(Q, T).'), []);
  assert.deepEqual(methods(source + 's.attach(T.centroid()).dr'), []);
  assert.deepEqual(methods(source + 'mw.matrix(rows).apply(mw.vector(1, 2)).do'), ['dot']);
  assert.deepEqual(methods(source + 'mw.matrix(rows).apply(Q).di'), ['distanceTo']);
});

test('overloaded scene methods suggest properties appropriate to the result', () => {
  assert.ok(methods("const t = s.play('Time', { value: 0 }); t.").includes('by'));
  assert.deepEqual(methods('const move = s.play(s.draw(path)); move.'), []);
  assert.deepEqual(methods("const choice = s.select('Mode', ['A', 'B']); choice."), ['value', 'class']);
  assert.deepEqual(methods("const rule = s.choice('Heights', ['Lower', 'Upper']); rule."), ['value', 'class']);
  assert.deepEqual(methods('const picks = s.select(items, { limit: 2 }); picks.cl'), ['clear']);
});

test('CSS class completion follows visual handles and preserves each receiver across chains', () => {
  for (const expression of [
    "s.button('Add', add)", "s.slider('Speed', {})", "s.play('Time', {})", "s.toggle('Auto')",
    "s.select('Shape', ['A', 'B'])", "s.readout('n', () => n.value)", "s.math('x')", 's.math`x = ${x}`',
    's.views', 's.results', 's.controls', 's.view(box)', 's.row(a, b)', 's.column(a, b)', 's.grid(options)',
    's.group(A, B)', 's.history()', 's.steps', "s.step('Draw', () => s.draw(edge))",
    's.attach(MathWidgets.point(0, 1)).draggable()', 's.attach(MathWidgets.segment(A, B).point())',
    's.attach(MathWidgets.circle().point())', 's.viewOf(P)', 's.attach(MathWidgets.polygon([A, B, C]))',
    's.axes()', 's.plot()', 's.space()', 's.attach(MathWidgets.surface(fn, u, v), { space })'
  ]) {
    const before = methods(expression + '.');
    assert.ok(before.includes('class'), expression);
    assert.deepEqual(methods(`const item = ${expression}.class('featured', 'selected'); item.`), before, expression);
  }
  for (const expression of ['s', 's.state(0)', 's.play(s.draw(P))', 's.select(row)', 's.layout({})',
    'MathWidgets.midpoint(A, B)', 'MathWidgets.point(0, 1)', 'MathWidgets.graph(fn)', 'MathWidgets.vector(1, 0)']) {
    assert.ok(!methods(expression + '.').includes('class'), expression);
  }
  assert.deepEqual(methods("s.button('Add', add).class('primary').en"), ['enabledWhen']);
  assert.deepEqual(methods("s.attach(MathWidgets.point(0, 1)).class('focus').draggable().mo"), ['moveTo', 'moveBy']);
  assert.deepEqual(methods("s.slider('Speed', {}).class('rate').to"), ['to']);
  assert.match(assistContext("s.button('Add', add).class(").hint.description, /::part\(primary\)/);
});

test('the layout menu covers section properties, nesting and both forms of row', () => {
  for (const name of ['layout', 'row', 'column', 'views', 'controls', 'results']) {
    assert.ok(methods('s.').includes(name), name);
  }
  const nested = 's.column(s.row(axes, s.con';
  assert.deepEqual(methods(nested), ['controls']);
  assert.match(assistContext('s.row(').hint.description, /s\.row\(count, make\)/);
  assert.equal(assistContext('s.column(s.row(axes, s.controls), ').hint.name, 'column');
});

test('the theme completion shows how to apply, read and reset the scene theme', () => {
  assert.deepEqual(methods('s.the'), ['theme']);
  const { hint } = assistContext('s.theme(');
  assert.equal(hint.example, "s.theme('./my-theme.css')");
  assert.match(hint.description, /s\.theme\(\)/);
  assert.match(hint.description, /s\.theme\('calgary'\)/);
});

test('comments, quoted text and unrelated JavaScript stay out of the completion menu', () => {
  for (const source of ['// s.', '/* s.', "s.label('s.", 's.math`s.', 'Math.', 'other.point(1).', 'x + y']) {
    assert.deepEqual(methods(source), []);
  }
  assert.deepEqual(methods("const note = 'MathWidgets.point('; // s.\nMathWidgets.segm"), ['segment']);
  assert.deepEqual(methods("/* s.math('a') */ MathWidgets.segm"), ['segment']);
  assert.equal(assistContext('s. // comment').options.length, 0);
  assert.deepEqual(methods('const canvas = document.createElement("canvas"); canvas.'), []);
});

test('completion edits preserve neighboring code and distinguish calls from properties', () => {
  function accept(marked, explicit = false) {
    const cursor = marked.indexOf('|');
    const source = marked.replace('|', '');
    const state = assistContext(source, cursor, explicit);
    const { from, to, text, caret } = assistEdit(source, cursor, state, state.options[0]);
    const next = source.slice(0, from) + text + source.slice(to);
    return next.slice(0, caret) + '|' + next.slice(caret);
  }
  assert.equal(accept("const P = MathWidgets.poi|;"), "const P = MathWidgets.point(|);");
  assert.equal(accept("MathWidgets.poi|nt(0, 0)"), "MathWidgets.point|(0, 0)");
  assert.equal(accept("s.attach(MathWidgets.point(0, 0)).dr|"), "s.attach(MathWidgets.point(0, 0)).draggable()|");
  assert.equal(accept("s.button('Add', add).cla|"), "s.button('Add', add).class(|)");
  assert.equal(accept('s.steps.ind|'), 's.steps.index|');
  assert.equal(accept('s.lay|'), 's.layout(|)');
  assert.equal(accept('s.row(s.views|, s.controls)'), 's.row(s.views|, s.controls)');
  assert.equal(accept('s.column(s.row(axes, s.con|), formula)'), 's.column(s.row(axes, s.controls|), formula)');
  assert.equal(accept('s.column(s.res|)'), 's.column(s.results|)');
  assert.equal(accept("MathWidgets.scene('custom-tag', scene => {\n  |\n})", true),
    "MathWidgets.scene('custom-tag', scene => {\n  scene.attach(|)\n})");
});

test('error help suggests a local correction without executing the editor text', () => {
  assert.equal(suggestFix('TypeError: MathWidgets.pont is not a function', "MathWidgets.pont(0, 0)", 1), 'Did you mean MathWidgets.point?');
  assert.equal(suggestFix('s.plto is not a function', 's.plto()', 1), 'Did you mean s.plot?');
  assert.equal(suggestFix('s.attach(...).dragable is not a function', "s.attach(MathWidgets.point(1, 1)).dragable()", 1), 'Did you mean .draggable?');
  const source = 'const f = MathWidgets.graph(x => x ** 2, [-1, 1]);\nf.tangnt(P)';
  assert.equal(suggestFix('f.tangnt is not a function', source, 2), 'Did you mean f.tangent?');
  assert.match(suggestFix('s.point is not a function', "s.point('P', 1, 2)", 1), /MathWidgets\.point.*s\.attach/);
  assert.match(suggestFix('P.draggable is not a function', 'const P = MathWidgets.point(1, 2); P.draggable()', 1), /s\.viewOf\(P\)\.draggable/);
  assert.match(suggestFix('s.playing is not a function', 's.playing()', 1), /without parentheses/);
  assert.match(suggestFix('ReferenceError: sin is not defined', 'sin(1)', 1), /Math.sin/);
  assert.match(suggestFix('SyntaxError: Unexpected end of input', 's.point(', 1), /closing/);
  assert.equal(suggestFix('A slider step must be positive.', '', 1), '');
});
