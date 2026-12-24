// Share the editor's tokenizer so commented-out calls and quoted examples
// don't change which scene is exported or which theme is imported.
const scriptTokens = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:\\[\s\S]|[^'\\\n])*'?|"(?:\\[\s\S]|[^"\\\n])*"?|`(?:\\[\s\S]|[^`\\])*`?|[$_\p{ID_Start}][$\p{ID_Continue}]*|=>|\?\.|\S/gu;
function* literalArguments(source, methods) {
  let method, previous, value;
  for (const [word] of source.matchAll(scriptTokens)) {
    if (word.startsWith('//') || word.startsWith('/*')) continue;
    if (value !== undefined && (word === ',' || word === ')')) yield value;
    value = undefined;
    if (previous === '(' && methods.includes(method) && /^['"\x60]/.test(word) && word.endsWith(word[0])) {
      value = word.slice(1, -1);
    }
    method = previous;
    previous = word;
  }
}

// This function is serialized into the preview and the exported file.
// Each run has its own element registry, styles and animation lifecycle.
function mount(embedded) {
  const root = document.querySelector('main');
  const source = JSON.parse(document.getElementById('widget-source').textContent);
  const styles = document.getElementById('widget-css');
  // Treat the stylesheet as text even if it contains HTML closing tags.
  const style = document.createElement('style');
  style.textContent = styles ? JSON.parse(styles.textContent) : '';
  document.head.append(style);
  const attachment = document.getElementById('widget-theme');
  if (attachment) {
    // Never parse an imported stylesheet as markup or apply it to the page.
    const { path, css } = JSON.parse(attachment.textContent);
    const template = document.createElement('template');
    template.id = 'mw-theme:' + path;
    template.content.textContent = css;
    document.head.append(template);
  }
  if (embedded) {
    window.addEventListener('themeerror', event => {
      event.preventDefault();
      parent.postMessage({ type: 'theme-needed', path: event.detail.theme }, '*');
    });
    // Editing the CSS should leave the scene, sliders and animations intact.
    window.addEventListener('message', event => {
      if (event.source !== parent || event.data?.type !== 'scene-css') return;
      const next = event.data.css;
      if (typeof next === 'string' && style.textContent !== next) style.textContent = next;
    });
  }
  function report(message, cause, event) {
    const where = String(cause?.stack ?? '').match(/mathwidgets-scene\.js:(\d+)(?::(\d+))?/);
    const line = Number(where?.[1] ?? event?.lineno);
    const column = Number(where?.[2] ?? event?.colno);
    if (embedded) parent.postMessage({ type: 'scene-error', message, line, column }, '*');
    else root.textContent = message;
  }
  window.addEventListener('error', e => {
    const message = (e.message || 'The scene could not be drawn.')
      .replace(/^Uncaught /, '').replace("Failed to execute 'append' on 'Element': ", '');
    report(message, e.error, e);
  });
  window.addEventListener('unhandledrejection', e => report(String(e.reason), e.reason));
  let first;
  const api = window.MathWidgets;
  function register(create) {
    return (name, build) => {
      const result = create(name, build);
      first ??= name;
      return result;
    };
  }
  window.MathWidgets = {
    ...api,
    scene: register(api.scene),
    defineWidget: register(api.defineWidget)
  };
  const script = document.createElement('script');
  script.textContent = source + '\n//# sourceURL=mathwidgets-scene.js';
  document.body.append(script);
  if (!first) {
    if (!root.textContent) report('Define a scene with MathWidgets.scene("your-tag", s => { … }).');
    return;
  }
  const widget = document.createElement(first);
  root.append(widget);
  if (embedded) {
    const parts = new Set();
    for (const element of widget.shadowRoot?.querySelectorAll('[part]') ?? []) {
      for (const part of element.getAttribute('part').split(/\s+/)) if (part) parts.add(part);
    }
    parent.postMessage({ type: 'scene-ready', tag: first, parts: [...parts] }, '*');
    new ResizeObserver(() => {
      parent.postMessage({ type: 'scene-size', height: Math.ceil(root.getBoundingClientRect().height) }, '*');
    }).observe(root);
  }
}
function documentFor(source, embedded, css = '', themeFile, title = currentTitle()) {
  const safe = value => JSON.stringify(value).replaceAll('<', '\\u003c');
  const policy = embedded
    ? '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; base-uri \'none\'; form-action \'none\'">'
    : '';
  // split the closing tag to keep this script valid when embedded in HTML
  const close = '<' + '/script>';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' + policy +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escape(title) + '</title><style>@layer studio{' +
    'body{margin:0;background:var(--widget-surface,white);color:var(--widget-ink,#282e29)}' +
    'main{box-sizing:border-box;max-width:940px;margin:auto;padding:' + (embedded ? '6px 5px' : 'clamp(12px,4vw,36px)') + '}' +
    '}</style></head><body><main></main><script>' + library + close +
    '<script id="widget-source" type="application/json">' + safe(source) + close +
    (css ? '<script id="widget-css" type="application/json">' + safe(css) + close : '') +
    (themeFile ? '<script id="widget-theme" type="application/json">' + safe(themeFile) + close : '') +
    '<script>(' + mount.toString() + ')(' + embedded + ');' + close + '</body></html>';
}

function importProject(text, name) {
  let source = text, css = '', themeFile;
  if (/\.html?$/i.test(name)) {
    // Read only the inert source records. Never attach a submitted HTML document.
    const match = text.match(/<script id="widget-source" type="application\/json">([^<]*)<[/]script>/);
    if (!match) throw new Error('This page has no MathWidgets source. Choose its JavaScript file.');
    source = JSON.parse(match[1]);
    const styles = text.match(/<script id="widget-css" type="application\/json">([^<]*)<[/]script>/);
    if (styles) css = JSON.parse(styles[1]);
    if (typeof css !== 'string') throw new Error('This page contains an invalid stylesheet.');
    const theme = text.match(/<script id="widget-theme" type="application\/json">([^<]*)<[/]script>/);
    if (theme) {
      themeFile = JSON.parse(theme[1]);
      if (!themeFilename(themeFile?.path) || typeof themeFile.css !== 'string') {
        throw new Error('This page contains an invalid theme file.');
      }
    }
  } else if (!/\.m?js$/i.test(name)) throw new Error('Choose a .js or MathWidgets .html file.');
  if (typeof source !== 'string' || !source.trim()) throw new Error('The selected file contains no scene code.');
  return { title: name.replace(/\.[^.]+$/, '').slice(0, 72), source, css, themeFile };
}

function themeFilename(path) {
  if (typeof path !== 'string') return null;
  let name = path.split(/[?#]/, 1)[0].split('/').pop();
  try { name = decodeURIComponent(name); } catch { /* Keep literal percent signs. */ }
  // Imported records and the sandbox can both supply this download name.
  return /^[^/\\:\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+\.css$/i.test(name) ? name : null;
}

function pageCssName(name, themeFile) {
  const theme = themeFilename(themeFile?.path);
  return name + (theme?.toLowerCase() === name.toLowerCase() + '.css' ? '-page.css' : '.css');
}

async function readProjectFiles(files) {
  if (files.length === 1 && !/\.css$/i.test(files[0].name)) {
    return importProject(await files[0].text(), files[0].name);
  }
  const script = files.find(file => /\.m?js$/i.test(file.name));
  const styles = files.filter(file => /\.css$/i.test(file.name));
  if (!script || styles.length !== files.length - 1 || styles.length > 2) {
    throw new Error('Choose a scene script with its optional page CSS and theme, or a standalone HTML page.');
  }
  const project = importProject(await script.text(), script.name);
  // A matching theme belongs inside the widget. A companion page stylesheet
  // remains in the CSS tab, including when both files are selected together.
  for (const path of literalArguments(project.source, ['theme'])) {
    const name = themeFilename(path);
    const index = styles.findIndex(file => file.name === name);
    if (index < 0) continue;
    project.themeFile = { path, css: await styles.splice(index, 1)[0].text() };
    break;
  }
  if (styles.length > 1) throw new Error('Choose only one page stylesheet and a theme named in your scene.');
  if (styles.length) project.css = await styles[0].text();
  return project;
}

function sceneTag(source) {
  for (const tag of literalArguments(source, ['scene', 'defineWidget'])) {
    if (/^[a-z][a-z0-9._-]*-[a-z0-9._-]+$/.test(tag)) return tag;
  }
  return null;
}

function slideSource(source, name, css = '', pageCss = name + '.css') {
  const tag = sceneTag(source);
  if (!tag) return null;
  return ['---', 'title: "Interactive mathematics"', 'format: mathslides-revealjs',
    ...(css ? ['css: ' + pageCss] : []),
    'mathslides:', '  widgets: [math-widgets.js, ' + name + '.js]', '---', '', '## Explore',
    '', '```mathplot', 'widget("' + tag + '")', '```', ''].join('\n');
}
