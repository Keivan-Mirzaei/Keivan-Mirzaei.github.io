const projectPrefix = 'mathwidgets:scene:';
const projects = new Map();
const themeDrafts = new Map();
const currentThemeFile = () => themeDrafts.has(active) ? themeDrafts.get(active) : projects.get(active)?.themeFile;
const dialog = byId('files');
const form = byId('file-form');
const content = byId('file-content');
const field = byId('name');
const message = byId('file-message');
const confirmFile = byId('confirm');
let submitFile;
function readProjects() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(projectPrefix)) continue;
      const id = key.slice(projectPrefix.length);
      if (!/^work-[\da-f-]+$/.test(id)) continue;
      try {
        const record = JSON.parse(localStorage.getItem(key));
        if (typeof record?.title !== 'string' || typeof record.source !== 'string') continue;
        if (typeof record.css !== 'string') record.css = '';
        if (!themeFilename(record.themeFile?.path) || typeof record.themeFile.css !== 'string') delete record.themeFile;
        projects.set(id, { ...record, saved: true });
      } catch { /* An unreadable entry should not hide other scenes. */ }
    }
  } catch { /* File exports also work when browser storage is blocked. */ }
}
function makeId() {
  return 'work-' + (crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join(''));
}
function addProject(title, source, css = '', themeFile) {
  const id = makeId();
  projects.set(id, { title, source, css, themeFile, saved: false });
  location.hash = id;
}

// The preview has no network access. The author can explicitly provide one
// CSS file for this scene without giving the iframe access to other files.
function showThemeFile(path) {
  if (path && !themeFilename(path)) return;
  byId('theme-panel').hidden = !path;
  if (!path) return;
  function attach(theme) {
    themeDrafts.set(active, theme);
    setFile(cssEditor.language);
    run();
  }
  const file = currentThemeFile();
  const attached = file?.path === path;
  byId('theme-status').textContent = attached ? 'Attached · ' + path : 'Choose ' + path + ' to preview this theme.';
  byId('remove-theme').hidden = !attached;
  byId('choose-theme').textContent = attached ? 'Replace CSS' : 'Choose CSS';
  byId('choose-theme').onclick = () => {
    const input = byId('theme-input');
    const id = active;
    const previewFrame = frame;
    input.value = '';
    input.onchange = async () => {
      const selected = input.files[0];
      if (!selected) return;
      if (!/\.css$/i.test(selected.name)) return notice('Choose a .css file.');
      let css;
      try { css = await selected.text(); }
      catch { return notice('Could not read that CSS file.'); }
      if (id !== active || previewFrame !== frame) return;
      attach({ path, css });
    };
    input.click();
  };
  byId('remove-theme').onclick = () => attach(null);
}
let focusBlank = false;
function fileDialog(title, submitLabel, value = '') {
  byId('dialog-title').textContent = title;
  field.value = value;
  field.disabled = !submitLabel;
  byId('name-label').hidden = !submitLabel;
  confirmFile.hidden = !submitLabel;
  confirmFile.textContent = submitLabel;
  content.replaceChildren();
  message.textContent = '';
  submitFile = null;
  dialog.showModal();
  if (submitLabel) { field.focus(); field.select(); }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  if (field.value.trim()) submitFile?.(field.value.trim());
  else message.textContent = 'Give your scene a name.';
});
byId('close-dialog').onclick = () => dialog.close();
function slug(name) {
  return name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene';
}
function newProject() {
  fileDialog('New scene', 'Create scene', 'My scene');
  const themeLabel = make('label', 'Theme', 'theme-field');
  const theme = make('select');
  theme.name = 'theme';
  theme.add(new Option('Calgary (default)', 'calgary'));
  theme.add(new Option('Custom CSS', 'custom'));
  themeLabel.append(theme);
  const choices = make('fieldset', undefined, 'choices');
  choices.append(make('legend', 'Starting point'));
  for (const [key, [title, info]] of Object.entries(starters)) {
    const option = make('label');
    const radio = make('input');
    radio.type = 'radio';
    radio.name = 'starter';
    radio.value = key;
    radio.checked = key === 'blank';
    option.append(radio, make('strong', title), make('span', info));
    choices.append(option);
  }
  content.append(themeLabel, choices);
  submitFile = name => {
    const tag = 'demo-' + slug(name);
    const key = form.elements.starter.value;
    // Keep the theme in the editable source, including offline and slide exports.
    const prefix = theme.value === 'custom' ? "  s.theme('./my-theme.css');\n" : '';
    dialog.close();
    focusBlank = key === 'blank';
    addProject(name, sceneCode(tag, prefix + starters[key][2]));
  };
}

function storeProject() {
  if (byId('workbench').hidden || dialog.open) return;
  const current = projects.get(active);
  const source = code.value;
  const css = cssCode.value;
  const themeFile = currentThemeFile();
  fileDialog('Save scene', 'Save in browser', current?.title ?? currentTitle());
  const copy = make('input');
  if (current?.saved) {
    const label = make('label', undefined, 'copy-as');
    copy.type = 'checkbox';
    label.append(copy, make('span', 'Save as a separate copy'));
    content.append(label);
  }
  content.append(make('p', 'Open this scene again in this browser, or download the source to use elsewhere.'));
  content.append(action('Download JavaScript', () => download(filename() + '.js', source, 'text/javascript'), 'outline'));
  if (css) content.append(action('Download CSS', () => download(pageCssName(filename(), themeFile), css, 'text/css'), 'outline'));
  if (themeFile) content.append(action('Download theme', () =>
    download(themeFilename(themeFile.path), themeFile.css, 'text/css'), 'outline'));
  submitFile = title => {
    const id = !current || copy.checked ? makeId() : active;
    const record = { title, source, css, themeFile, updated: Date.now() };
    try {
      localStorage.setItem(projectPrefix + id, JSON.stringify(record));
    } catch {
      message.textContent = 'Browser storage is unavailable or full. Use Save HTML to keep the whole scene in a single file.';
      return;
    }
    projects.set(id, { ...record, saved: true });
    drafts.delete(id);
    cssDrafts.delete(id);
    themeDrafts.delete(id);
    dialog.close();
    if (id !== active) location.hash = id;
    else { setTitle(); status(); }
    notice('Saved in this browser.');
  };
}
function openProjects() {
  fileDialog('Open scene', '');
  const fromFile = action('Choose files…', () => byId('import').click(), 'outline');
  content.append(fromFile, make('p', 'Choose a scene script with its optional theme and page CSS, or an HTML page exported by Studio. Only run code you trust.'));
  content.append(make('h3', 'In this browser'));
  const list = make('div', undefined, 'files-list');
  const items = [...projects].sort((a,b) => (b[1].updated ?? Infinity) - (a[1].updated ?? Infinity));
  for (const [id, record] of items) {
    const item = action('', () => {
      dialog.close();
      if (location.hash === '#' + id) route();
      else location.hash = id;
    });
    item.append(make('strong', record.title), make('span', !record.saved || drafts.has(id) || cssDrafts.has(id) || themeDrafts.has(id) ? 'Draft in this tab' :
      new Date(record.updated).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })));
    list.append(item);
  }
  if (!items.length) list.append(make('p', 'Save a scene to find it here.'));
  content.append(list);
}

byId('import').addEventListener('change', async event => {
  const files = [...event.target.files];
  if (!files.length) return;
  event.target.value = '';
  try {
    const {title, source, css, themeFile} = await readProjectFiles(files);
    if (!dialog.open) return;
    dialog.close();
    addProject(title, source, css, themeFile);
  } catch (e) { message.textContent = e.message; }
});

function slideDialog() {
  fileDialog('Use in Quarto', '');
  const name = filename();
  const source = code.value;
  const css = cssCode.value;
  const themeFile = currentThemeFile();
  const themeName = themeFile && themeFilename(themeFile.path);
  const pageCss = pageCssName(name, themeFile);
  const qmd = slideSource(source, name, css, pageCss);
  if (!qmd) {
    message.textContent = 'Give the scene a literal hyphenated tag, such as my-curve, before creating a slide.';
    return;
  }
  content.append(make('p', 'Put these files beside the _extensions folder in your extracted MathSlides kit. Render the .qmd file with Quarto.'));
  const actions = make('div', undefined, 'files-list');
  actions.append(action(name + '.qmd ↓', () => download(name + '.qmd', qmd, 'text/plain')),
    action(name + '.js ↓', () => download(name + '.js', source, 'text/javascript')));
  if (css) actions.append(action(pageCss + ' ↓', () => download(pageCss, css, 'text/css')));
  if (themeFile) {
    content.append(make('p', 'Keep the theme at ' + themeFile.path + ' relative to the rendered HTML page.'));
    actions.append(action(themeName + ' ↓', () => download(themeName, themeFile.css, 'text/css')));
  }
  actions.append(action('math-widgets.js ↓', saveLibrary));
  content.append(actions, make('pre', qmd));
}
byId('new').onclick = newProject;
byId('open').onclick = openProjects;
byId('store').onclick = storeProject;
byId('slides').onclick = slideDialog;
window.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && !byId('workbench').hidden) {
    event.preventDefault();
    storeProject();
  }
});
