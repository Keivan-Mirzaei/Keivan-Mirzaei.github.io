import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const source = ['files.js', 'catalog.js', 'assist.js', 'css-editor.js'].map(name =>
  readFileSync(new URL('../widgets/_studio/' + name, import.meta.url), 'utf8')).join('\n');
const studio = new Script(source + '\n({ assistContext, cssContext, cssEdit, cssHighlight, cssStarter, setupCssEditor })');
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const { assistContext, cssContext, cssEdit, cssHighlight, cssStarter } = studio.runInNewContext({ escape });

function accept(marked, name, explicit = false) {
  const cursor = marked.indexOf('|');
  const source = marked.replace('|', '');
  const context = cssContext(source, cursor, explicit, 'my-scene');
  const item = context.options.find(entry => entry.name === name);
  assert.ok(item, name + ' suggested in ' + marked);
  const { from, to, text, caret } = cssEdit(source, cursor, context, item);
  const next = source.slice(0, from) + text + source.slice(to);
  return next.slice(0, caret) + '|' + next.slice(caret);
}

test('CSS suggestions prioritize actual scene parts and complete standard and custom names', () => {
  const state = cssContext('rose-lab::part(', undefined, false, 'rose-lab',
    ['dot', 'dot', 'custom-mark', 'not a part', 'bad<part>']);
  const names = Array.from(state.options, item => item.name);
  assert.deepEqual(names.slice(0, 2), ['dot', 'custom-mark']);
  assert.equal(names.length, new Set(names).size);
  assert.ok(!names.includes('not a part') && !names.includes('bad<part>'));
  for (const part of ['controls', 'widget', 'sidebar', 'layout-body', 'scene-row', 'scene-column', 'formula']) {
    assert.ok(names.includes(part));
  }
  assert.equal(state.options[0].example, 'rose-lab::part(dot) { fill: #cb5829; }');
  assert.equal(cssContext('@media (width > 480px) { rose-lab::part(controls)').hint.name, 'controls');
  assert.equal(cssContext('rose-lab::part(curve', undefined, false, 'rose-lab', ['curves']).options[0].name, 'curve');
});

test('CSS completion preserves surrounding selectors, declarations and closing parentheses', () => {
  assert.equal(accept('my-scene::part(co|ntrols) { gap: 1rem; }', 'controls'), 'my-scene::part(controls)| { gap: 1rem; }');
  assert.equal(accept('other-scene::pa|', 'dot'), 'other-scene::part(dot) {\n  |\n}');
  assert.equal(accept('::part(|', 'button'), 'my-scene::part(button) {\n  |\n}');
  assert.equal(accept('|', 'axis', true), 'my-scene::part(axis) {\n  |\n}');
  assert.equal(accept('my-scene { --wid| }', '--widget-sidebar'), 'my-scene { --widget-sidebar: | }');
  assert.equal(accept('my-scene { --widget-ink|: teal; }', '--widget-ink'), 'my-scene { --widget-ink|: teal; }');
  assert.equal(accept('a { fill: var(--ge|); }', '--geometry-accent'), 'a { fill: var(--geometry-accent)|; }');
  assert.equal(accept('a { fill: var(--|', '--widget-accent'), 'a { fill: var(--widget-accent)|');
  assert.equal(accept('a { | }', '--widget-button', true), 'a { --widget-button: | }');
});

test('live CSS parts retain the exact case of custom class names', () => {
  const source = 'counter-lab::part(reset';
  const state = cssContext(source, source.length, false, 'counter-lab',
    ['button', 'primary', 'resetButton', 'resetButton']);
  assert.deepEqual(Array.from(state.options, item => item.name), ['resetButton']);
  const edit = cssEdit(source, source.length, state, state.options[0]);
  assert.equal(source.slice(0, edit.from) + edit.text, 'counter-lab::part(resetButton) {\n  \n}');
});

test('CSS suggests named elements first only when their parts exist in the preview', () => {
  const { classes } = assistContext([
    "s.button('Reset', reset).class('danger');",
    "const add = s.button('Add one', addOne);",
    "add.class('primary', 'shared');",
    "if (extra) add.class('missing');",
    "// add.class('comment');",
    "s.math(\".class('string')\");"
  ].join('\n'));
  assert.deepEqual(Array.from(classes), ['danger', 'primary', 'shared', 'missing']);
  const parts = ['widget', 'controls', 'button', 'primary', 'shared', 'danger', 'comment', 'string'];
  const { options } = cssContext('counter-lab::part(', undefined, false, 'counter-lab', parts, classes);
  assert.deepEqual(Array.from(options.slice(0, 3), entry => entry.name), ['primary', 'shared', 'danger']);
  assert.ok(!options.some(entry => entry.name === 'missing'));
  assert.equal(options[0].signature, 'counter-lab::part(primary)');
  assert.match(options[0].description, /\.class\('primary'\)/);
});

test('suggestions stay out of comments and strings and highlighting escapes every line', () => {
  for (const text of ['/* .a::part(', 'a { content: "--widget-', "b { content: '::part(", 'a::before', 'a { color: red']) {
    assert.equal(cssContext(text).options.length, 0);
  }
  const html = cssHighlight('/* <untrusted> & \n <img> */\nmy-scene::part(curve) { color: #fff; }\n');
  assert.equal(html.match(/class="line"/g).length, 4);
  assert.match(html, /&lt;untrusted&gt; &amp;/);
  assert.match(html, /class="comment"> &lt;img&gt; \*\//);
  assert.doesNotMatch(html, /<img>/);
  assert.match(html, /class="number">#fff/);
});

test('starter styles suit the available controls and marks', () => {
  const rose = cssStarter('rose-lab', ['curve', 'control', 'control-label']);
  assert.match(rose, /rose-lab::part\(control-label\)/);
  assert.doesNotMatch(rose, /::part\(button\)/);
  const formula = cssStarter('formula-lab', ['formula', 'controls']);
  assert.match(formula, /formula-lab::part\(formula\)/);
  assert.doesNotMatch(formula, /::part\(controls\)/);
  assert.match(cssStarter('demo-x', ['button']), /demo-x::part\(button\)/);
});

test('studio tabs keep separate sources, only preview user changes and offer an editable starter', () => {
  class Node extends EventTarget {
    constructor(id) {
      super();
      this.id = id;
      this.classList = { add() {} };
      this.value = '';
      this.attrs = new Map();
    }
    focus() { document.activeElement = this; }
    append() {}
    replaceChildren() {}
    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    removeAttribute(name) { this.attrs.delete(name); }
    setSelectionRange(from, to) { this.selectionStart = from; this.selectionEnd = to; }
    setRangeText(text, from, to) { this.value = this.value.slice(0, from) + text + this.value.slice(to); }
    click() { this.dispatchEvent(new Event('click')); }
  }

  const document = { createElement: () => new Node() };
  const identifiers = new Map();
  function byId(id) {
    if (!identifiers.has(id)) identifiers.set(id, new Node(id));
    return identifiers.get(id);
  }
  const field = byId('css-code');
  field.parentElement = byId('css-source');
  const { setupCssEditor } = studio.runInNewContext({ Event, document, byId, escape });
  const changes = [], switches = [];
  const editor = setupCssEditor({
    onChange: text => changes.push(text),
    onSwitch: lang => switches.push(lang),
    tag: () => 'rose-lab', getParts: () => ['curve', 'dot']
  });
  byId('code').value = 'keep this JavaScript';
  editor.load('');
  byId('css-tab').click();
  assert.equal(editor.language, 'css');
  assert.ok(byId('source').hidden && !byId('css-source').hidden);
  assert.equal(field.value, '');
  assert.ok(field.placeholder.includes('rose-lab::part(curve)'));
  assert.equal(changes.length, 0);
  byId('css-starter').click();
  assert.equal(changes.length, 1);
  assert.equal(field.value, cssStarter('rose-lab', ['curve', 'dot']));
  field.value = 'rose-lab { --widget-accent: purple; }';
  field.dispatchEvent(new Event('input'));
  byId('css-tab').dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowLeft' }));
  assert.equal(document.activeElement, byId('js-tab'));
  assert.equal(editor.language, 'js');
  editor.select('css', true);
  assert.equal(document.activeElement, field);
  assert.deepEqual(switches, ['css', 'js', 'css']);
  assert.equal(changes[1], field.value);
  assert.equal(byId('code').value, 'keep this JavaScript');
  editor.load('/* saved CSS */');
  assert.equal(changes.length, 2);
  assert.equal(field.value, '/* saved CSS */');
});
