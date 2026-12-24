import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// Exercise the actual New scene dialog and the blank scene's first action.
test('New scenes use Calgary implicitly and keep custom CSS paths when adding a point', () => {
  const read = name => readFileSync(new URL('../widgets/' + name, import.meta.url), 'utf8');
  class Node extends EventTarget {
    children = [];
    style = {};
    append(...nodes) { this.children.push(...nodes); }
    add(option) { this.append(option); this.value ??= option.value; }
    replaceChildren(...nodes) { this.children = nodes; }
    querySelector() { return null; }
    setAttribute() {}
    showModal() {}
    close() {}
    focus() {}
    select() {}
    setSelectionRange(start) { this.selectionStart = start; }
  }
  const nodes = {};
  const byId = id => nodes[id] ??= new Node();
  byId('sources').textContent = read('scenes.html').split('<script id="sources" type="application/json">')[1].split('</script>')[0];
  const starter = { value: 'blank' };
  byId('file-form').elements = { starter };
  const studio = ['studio.js', 'course.js', 'files.js', 'projects.js'].map(file => read('_studio/' + file)).join('\n');
  const actions = runInNewContext(studio +
    '\n({newProject, run, submit: () => {submitFile("Try"); return projects.get(location.hash).source;} })', {
    document: { getElementById: byId, createElement: () => new Node() },
    Option: class { constructor(text, value) { this.text = text; this.value = value; } },
    window: new Node(), Event, navigator: { platform: '' }, crypto: { randomUUID: () => 'test' }, location: {},
    make: () => new Node(), assistant: { reset() {} },
    cssEditor: { reset() {}, select(tab) { assert.equal(tab, 'js'); } },
    currentTitle: () => 'Try', status() {}, original() {}, lastRun: ''
  });
  function create(theme) {
    actions.newProject();
    const select = byId('file-content').children[0].children[0];
    assert.deepEqual(Object.fromEntries(select.children.map(option => [option.value, option.text])),
      { calgary: 'Calgary (default)', custom: 'Custom CSS' });
    assert.equal(select.value, 'calgary');
    if (theme) select.value = theme;
    return actions.submit();
  }
  const editor = byId('code');
  editor.value = create('custom');
  actions.run();
  assert.equal(byId('blank-tip').hidden, false);
  byId('first-point').dispatchEvent(new Event('click'));
  assert.match(editor.value, /s\.theme\('\.\/my-theme\.css'\);\n  const P = MathWidgets\.point\(0, 1\);\n  s\.attach\(P, { label: 'P' }\)\.draggable\(\);/);
  assert.equal(editor.selectionStart, editor.value.indexOf('\n}'));
  assert.equal(byId('blank-tip').hidden, true);
  starter.value = 'graph';
  const graph = create();
  assert.doesNotMatch(graph, /s\.theme/);
  assert.equal(create('custom'), graph.replace('{\n', "{\n  s.theme('./my-theme.css');\n"));
});
