import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext, Script } from 'node:vm';

const read = name => readFileSync(new URL('../widgets/' + name, import.meta.url), 'utf8');
const page = read('scenes.html');
const library = page.split('<script id="widget-library">')[1].split('</script>')[0];
const { sources, lessons } = JSON.parse(page.split('<script id="sources" type="application/json">')[1].split('</script>')[0]);
const { importProject, readProjectFiles, documentFor, sceneTag, slideSource, pageCssName } = runInNewContext(
  read('_studio/files.js') + '\n({ importProject, readProjectFiles, documentFor, sceneTag, slideSource, pageCssName })', {
    library, currentTitle: () => 'A <test> lesson', escape: title => title.replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  }
);

test('Studio uses the same embedded library for inline math, previews and downloads', () => {
  const scripts = [...page.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 3);
  assert.equal(scripts[0][2], read('math-widgets.js'));
  assert.match(scripts[1][1], /application\/json/);
  assert.doesNotThrow(() => new Script(scripts[2][2]));
  assert.ok(scripts[2][2].includes(read('_studio/course.js')));
  assert.doesNotMatch(page, /Try it yourself|Worked solution|Show a hint|id="quiz-heading"/);
});

test('views load on first visit and keep search results and filters across visits', () => {
  class Element extends EventTarget {
    children = [];
    value = '';
    classList = { contains: () => false };
    append(...nodes) { this.children.push(...nodes); }
    add(option) { this.append(option); }
    querySelectorAll() { return this.children; }
    querySelector() { return this.children[0]; }
    replaceChildren(...nodes) { this.children = nodes; }
    setAttribute() {}
  }
  const nodes = {};
  const byId = id => nodes[id] ??= new Element();
  byId('steps').append(...['#draw', '#measure', '#reflect'].map(hash => ({ hash })));
  const card = new Element();
  card.id = 'bezier-lab';
  card.append(new Element());
  byId('examples').append(card);
  const location = { hash: '#learn' };
  const window = Object.assign(new EventTarget(), { scrollTo() {} });
  const item = { name: 'class', signature: '.class(name)', description: 'Style a Bézier curve' };
  const visit = hash => { location.hash = hash; window.dispatchEvent(new Event('hashchange')); };
  const storage = new Map();
  byId('scene-css').append(new Element());
  runInNewContext(read('_studio/learning.js') + '\n' + read('_studio/workspace.js'), {
    byId, location, window, document: { createElement: () => new Element() }, Option: class {},
    examples: { 'shortest-path': ['Path', 'Geometry'], 'bezier-lab': ['Bézier', 'Curves'] },
    MathWidgets: { inlineMath: tex => ({ tex }) },
    sources, lessons, documentFor, styles: { 'bezier-lab': 'stroke: teal' },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    course: [['Basics', 'field-lab', 'Rotate a vector field']],
    widgetCatalog: ['curve', 'point'].map(type => ({ ...item, type, example: type + ".class('mark')" })),
    active: undefined, dialog: {}, code: {}, paint: {}, readProjects() {},
    setupAssistant: () => ({ reset() {} }), setupCssEditor: () => ({ reset() {} })
  });
  assert.equal(byId('course').children.length, 1);
  assert.equal(byId('results').children.length, 0);
  assert.equal(byId('filters').children.length, 0);
  assert.equal(byId('resume').href, '#topic-field-lab');
  visit('#topic-field-lab');
  assert.equal(byId('reader').hidden, false);
  assert.equal(byId('open-lesson').href, '#lesson-field-lab');
  assert.match(byId('reader-preview').children[0].srcdoc, /<title>Rotate a vector field<\/title>/);
  assert.ok(byId('instruction').children.some(part => part.tex === '90^\\circ'));
  assert.ok(byId('definition').children.some(part => part.textContent === 'mw.vectorField'));
  assert.equal(byId('scene-js').textContent, sources['field-lab']);
  visit('#learn');
  assert.equal(byId('reader-preview').children.length, 0);
  assert.equal(byId('resume').textContent, 'Resume 1.1 →');
  visit('#api');
  const results = byId('results');
  assert.equal(results.children.length, 1);
  const first = results.children[0];
  const search = byId('find-api'), filter = byId('api-type');
  search.value = 'BEZIER mark';
  search.dispatchEvent(new Event('input'));
  assert.equal(results.children[0], first);
  filter.value = 'point';
  filter.dispatchEvent(new Event('change'));
  assert.equal(results.children[0].children[0].children[2].textContent, "point.class('mark')");
  visit('#gallery');
  const input = byId('find-example');
  input.value = 'BEZIER teal';
  input.dispatchEvent(new Event('input'));
  assert.equal(card.hidden, false);
  input.value = 'missing';
  input.dispatchEvent(new Event('input'));
  assert.equal(card.hidden, true);
  visit('#learn');
  visit('#api');
  assert.equal(byId('course').children.length, 1);
  assert.equal(filter.children.length, 2);
  assert.equal(filter.value, 'point');
  filter.value = '';
  filter.dispatchEvent(new Event('change'));
  assert.equal(results.children[0], first);
});

test('standalone pages reopen with exact editable source, including HTML in strings', () => {
  const source = sources['tangent-lab'] + '\nconst test = "</script><p>α</p>";';
  const exported = documentFor(source, false);
  assert.ok(exported.includes(library));
  assert.ok(exported.includes('<title>A &lt;test&gt; lesson</title>'));
  assert.ok(!exported.includes('<p>α</p>'));
  assert.equal((exported.match(/<\/script>/g) ?? []).length, 3);
  assert.equal(importProject(exported, 'lesson.html').source, source);
  assert.equal(importProject(exported, 'lesson.html').css, '');
  assert.equal(importProject(source, 'lesson.js').source, source);
  assert.match(documentFor(source, true), /default-src 'none'/);
  assert.throws(() => importProject('<script>alert(1)</script>', 'other.html'), /no MathWidgets source/);
  assert.throws(() => importProject('  ', 'empty.js'), /no scene code/);
  assert.throws(() => importProject('other', 'bad.txt'), /Choose/);
});

test('styles survive HTML export as inert text even with HTML closing tags', () => {
  const source = sources['rose-lab'];
  const css = '/* </style></script><main>α</main> */\nrose-lab::part(curve) { stroke: red; }\n';
  const exported = documentFor(source, false, css);
  assert.ok(!exported.includes('<main>α</main>'));
  assert.equal((exported.match(/<\/script>/g) ?? []).length, 4);
  assert.equal((exported.match(/<\/style>/g) ?? []).length, 1);
  const project = importProject(exported, 'flower.htm');
  assert.equal(project.source, source);
  assert.equal(project.css, css);
  assert.equal(project.title, 'flower');
  const malformed = exported.replace(/(id="widget-css" type="application\/json">)[^<]*/, '$1{}');
  assert.throws(() => importProject(malformed, 'bad.html'), /invalid stylesheet/);
});

test('the preview reports available parts and accepts live CSS only from its parent', () => {
  const source = sources['rose-lab'];
  const css = 'rose-lab::part(curve) { stroke: green; }';
  const exported = documentFor(source, true, css);
  const scripts = [...exported.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
  const records = new Map(scripts.slice(1, -1).map(([, attrs, textContent]) =>
    [attrs.match(/id="([^"]+)"/)[1], { textContent }]));
  const events = {}, messages = [], widgets = [], styles = [];
  const window = { MathWidgets: { scene() {} }, addEventListener(type, fn) { events[type] = fn; } };
  const parent = { postMessage(data) { messages.push(data); } };
  const fragments = ['widget', 'button', 'button step-next', 'curve'].map(name =>
    ({ getAttribute: () => name }));
  const document = {
    head: { append: style => styles.push(style) },
    body: { append: script => runInNewContext(script.textContent, window) },
    getElementById: id => records.get(id),
    querySelector: () => ({ append: widget => widgets.push(widget) }),
    createElement: name => ({ name, shadowRoot: { querySelectorAll: () => fragments } })
  };
  runInNewContext(scripts.at(-1)[2], { window, document, parent, ResizeObserver: class { observe() {} } });
  assert.equal(messages[0].type, 'scene-ready');
  assert.equal(messages[0].tag, 'rose-lab');
  assert.deepEqual([...messages[0].parts], ['widget', 'button', 'step-next', 'curve']);
  assert.equal(styles[0].textContent, css);
  const data = { type: 'scene-css', css: css.replace('green', 'blue') };
  events.message({ source: {}, data });
  assert.equal(styles[0].textContent, css);
  events.message({ source: parent, data });
  assert.equal(styles[0].textContent, data.css);
  events.message({ source: parent, data: { type: 'scene-css', css: '' } });
  assert.equal(styles[0].textContent, '');
  assert.equal(widgets.length, 1);
  assert.equal(styles.length, 1);
});

test('Open accepts one script with optional CSS in either order, or one exported page', async () => {
  const file = (name, text) => ({ name, text: async () => text });
  const js = file('rose.mjs', sources['rose-lab']);
  const css = file('lesson.css', 'rose-lab { color: purple }');
  const html = file('rose.html', documentFor(await js.text(), false, await css.text()));
  for (const group of [[css, js], [js, css], [html]]) {
    const project = await readProjectFiles(group);
    assert.equal(project.title, 'rose');
    assert.equal(project.source, await js.text());
    assert.equal(project.css, await css.text());
  }
  assert.equal((await readProjectFiles([js])).css, '');
  for (const files of [[css], [js, js], [html, css], [js, css, html]]) {
    await assert.rejects(readProjectFiles(files), /Choose/);
  }
});

test('Studio keeps theme files inside the widget and page CSS outside through an HTML round trip', async () => {
  const file = (name, text) => ({ name, text: async () => text });
  const path = './themes/my%20theme.css?v=1';
  const source = sources['theme-lab'].replace("'calgary'", JSON.stringify(path));
  const js = file('talk.js', source);
  const custom = read('themes/my-theme.css') + '\n/* </script></style><main>test</main> */';
  const theme = file('my theme.css', custom);
  const page = file('talk.css', 'theme-lab::part(primary) { color: white; }');
  for (const files of [[js, theme], [page, theme, js], [theme, js, page]]) {
    const project = await readProjectFiles(files);
    assert.equal(project.css, files.includes(page) ? await page.text() : '');
    assert.equal(project.themeFile.path, path);
    assert.equal(project.themeFile.css, custom);
    const html = documentFor(source, false, project.css, project.themeFile);
    assert.ok(!html.includes('<main>test</main>'));
    const reopened = importProject(html, 'talk.html');
    assert.deepEqual(reopened, project);
    const invalid = html.replace(/(id="widget-theme" type="application\/json">)[^<]*/, '$1null');
    assert.throws(() => importProject(invalid, 'bad.html'), /invalid theme/);
  }
  await assert.rejects(readProjectFiles([js, page, file('other.css', '')]), /Choose/);
});

test('Studio ignores old examples in comments and strings when choosing a tag and theme', async () => {
  const source = [
    "// MathWidgets.scene('old-tag', s => s.theme('graph-page.css'));",
    'const sample = "MathWidgets.scene(\'another-tag\', s => s.theme(\'graph-page.css\'));";',
    "MathWidgets.scene /* note */ ('graph-demo', s => {",
    "  /* s.theme('graph-page.css'); */",
    "  s.theme ( './themes/GRAPH.CSS?v=1' );",
    "});"
  ].join('\n');
  const file = (name, text) => ({ name, text: async () => text });
  const project = await readProjectFiles([
    file('graph.js', source), file('graph-page.css', 'page'), file('GRAPH.CSS', 'theme')
  ]);
  assert.equal(sceneTag(source), 'graph-demo');
  assert.equal(sceneTag("scene('my-graph' + n, draw)"), null);
  assert.equal(project.css, 'page');
  assert.equal(project.themeFile.css, 'theme');
  const name = pageCssName('graph', project.themeFile);
  assert.equal(name, 'graph-page.css');
  assert.equal(pageCssName('graph'), 'graph.css');
  assert.match(slideSource(source, 'graph', project.css, name), /^css: graph-page\.css$/m);
});

test('imported theme records must yield a safe CSS filename for download', () => {
  for (const path of ['bad.js', './bad.js?file=ok.css', 'nested%2Ffile.css', '%00file.css', '../file%5Cother.css']) {
    const html = documentFor(sources['theme-lab'], false, '', { path, css: '' });
    assert.throws(() => importProject(html, 'scene.html'), /invalid theme/);
  }
});

test('browser saves retain CSS and theme files, support older scenes and keep separate copies independent', () => {
  const prefix = 'mathwidgets:scene:';
  const active = 'work-abc';
  const localStorage = {
    [prefix + active]: JSON.stringify({ title: 'Before CSS', source: sources['rose-lab'] }),
    getItem(key) { return this[key]; },
    setItem(key, value) { this[key] = value; }
  };
  const nodes = {};
  const make = () => ({
    append() {}, replaceChildren() {}, addEventListener() {}, focus() {}, select() {},
    showModal() { this.open = true; }, close() { this.open = false; }
  });
  let copy;
  const code = { value: sources['rose-lab'] };
  const cssCode = { value: 'rose-lab { color: teal; }' };
  const cssDrafts = new Map([[active, cssCode.value]]);
  const location = {};
  const api = runInNewContext(read('_studio/files.js') + '\n' + read('_studio/projects.js') +
    '\n({ readProjects, projects, storeProject, themeDrafts, submit: title => submitFile(title) })', {
    active, code, cssCode, cssDrafts, drafts: new Map(), localStorage, location,
    crypto: { randomUUID: () => 'def' }, window: make(), byId: id => nodes[id] ??= make(),
    make: tag => tag === 'input' ? copy = make() : make(), action: make,
    setTitle() {}, status() {}, notice() {}
  });
  api.readProjects();
  assert.equal(api.projects.get(active).css, '');
  const file = { path: './my-theme.css', css: read('themes/my-theme.css') };
  api.themeDrafts.set(active, file);
  api.storeProject();
  api.submit('Styled');
  assert.ok(!cssDrafts.has(active));
  assert.ok(!api.themeDrafts.has(active));
  assert.equal(JSON.parse(localStorage[prefix + active]).css, cssCode.value);
  cssCode.value = 'rose-lab { color: purple; }';
  api.themeDrafts.set(active, null);
  api.storeProject();
  copy.checked = true;
  api.submit('New theme');
  api.projects.clear();
  api.readProjects();
  assert.equal(api.projects.get(active).css, 'rose-lab { color: teal; }');
  assert.equal(api.projects.get(active).themeFile.css, file.css);
  assert.equal(api.projects.get(location.hash).themeFile, undefined);
  assert.equal(api.projects.get(location.hash).css, cssCode.value);
  assert.equal(api.projects.get(location.hash).source, code.value);
});

test('Quarto uses the custom element name even when a file or project was renamed', () => {
  const qmd = slideSource(sources['path-measure'], 'river');
  assert.match(qmd, /widgets: \[math-widgets\.js, river\.js\]/);
  assert.match(qmd, /widget\("shortest-path"\)/);
  assert.doesNotMatch(qmd, /css:/);
  assert.equal(sceneTag(sources['path-measure']), 'shortest-path');
  const styled = slideSource(sources['path-measure'], 'river', 'shortest-path { color: green; }');
  assert.match(styled, /^css: river\.css$/m);
  assert.match(styled, /widget\("shortest-path"\)/);
  assert.equal(slideSource('MathWidgets.scene(variable, s => {});', 'test'), null);
  for (const [id, source] of Object.entries(sources)) {
    assert.ok(slideSource(source, id), 'can render ' + id);
  }
});
