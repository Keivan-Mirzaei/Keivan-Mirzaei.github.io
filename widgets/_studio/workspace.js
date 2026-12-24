const assistant = setupAssistant({ code, paint, panel: byId('assist') });
let lastRun, lesson = -1;
const currentTitle = () => projects.get(active)?.title ?? examples[active][0];
const original = () => projects.get(active)?.source ?? sources[active];
const originalCss = () => projects.get(active)?.css ?? styles[active] ?? '';
const cssEditor = setupCssEditor({
  tag: () => previewTag ?? sceneTag(code.value),
  getParts: () => previewParts,
  getClasses: () => assistContext(lastRun ?? '').classes,
  onChange(css) {
    if (css === originalCss()) cssDrafts.delete(active);
    else cssDrafts.set(active, css);
    updateStyles();
    status();
  },
  onSwitch(language) {
    assistant.reset();
    if (!active) return;
    setFile(language);
    status();
    if (language === 'js') align();
  }
});
function filename() {
  const name = projects.has(active) ? slug(currentTitle()) : active;
  return name === 'math-widgets' ? 'my-math-widgets' : name;
}
function setTitle() {
  byId('heading').textContent = currentTitle();
  setFile(cssEditor.language);
  document.title = currentTitle() + ' · MathWidgets';
}
function setFile(language) {
  const file = language === 'css' ? pageCssName(filename(), currentThemeFile()) : filename() + '.js';
  const type = language === 'css' ? 'CSS' : 'JavaScript';
  byId('filename').textContent = file;
  byId('save-source').title = 'Download ' + file;
  byId('save-source').setAttribute('aria-label', 'Download ' + file);
  byId('copy').title = 'Copy ' + type;
  byId('restore').title = 'Restore the original ' + type;
  byId('shortcut').textContent = language === 'css' ? 'CSS updates live' : (apple ? '⌘ Enter' : 'Ctrl Enter') + ' to run';
}
function status() {
  byId('first-point').hidden = lastRun !== code.value;
  const project = projects.get(active);
  const changed = drafts.has(active) || cssDrafts.has(active) || themeDrafts.has(active);
  byId('filename').classList.toggle('edited', changed || project?.saved === false);
  byId('status').textContent = lastRun !== code.value ? 'JavaScript edited · Run to update the preview' :
    changed || project?.saved === false ? 'Draft in this tab · Save to keep it' :
    project ? 'Saved in this browser' :
    cssEditor.language === 'css' ? 'CSS updates the preview as you type' : 'Type MathWidgets. or s. for suggestions';
}
function reportError(message, line, column) {
  const lines = lastRun.split('\n');
  error.replaceChildren();
  if (Number.isInteger(line) && line > 0 && line <= lines.length + 1) {
    line = Math.min(line, lines.length);
    const index = line - 1;
    const goToLine = () => {
      if (byId('workbench').classList.contains('expanded')) expand();
      cssEditor.select('js');
      const start = lines.slice(0, index).reduce((n, row) => n + row.length + 1, 0);
      code.focus();
      code.setSelectionRange(start, start + lines[index].length);
      const mark = paint.children[index];
      if (mark) {
        code.scrollTop = mark.offsetTop - code.clientHeight / 3;
        align();
      }
    };
    const location = 'Line ' + line + (Number.isInteger(column) && column > 0 ? ', column ' + column : '');
    error.append(action(location + '  ↗', goToLine));
    paint.children[index]?.classList.add('issue');
  }
  error.append(make('strong', message));
  const hint = suggestFix(message, lastRun, line);
  if (hint) error.append(make('p', hint));
}

function load(text) {
  code.value = text;
  code.scrollTop = code.scrollLeft = 0;
  highlight();
  run();
}
function lessonLink(id) {
  return '#lesson-' + id;
}
function courseHeader() {
  byId('classroom').hidden = lesson < 0;
  if (lesson < 0) return;
  byId('lesson-number').href = '#topic-' + course[lesson][1];
  byId('lesson-number').textContent = (lesson + 1) + ' of ' + course.length + ' · ' + course[lesson][2];
  byId('earlier').hidden = lesson === 0;
  if (lesson > 0) byId('earlier').href = lessonLink(course[lesson - 1][1]);
  const next = course[lesson + 1];
  byId('later').href = next ? lessonLink(next[1]) : '#learn';
  byId('later').textContent = next ? 'Next lesson →' : 'Finish →';
}
// Keep the gallery and API filters on return. Refresh the current lesson marker.
const browseSections = { gallery: setupGallery, api: setupReference };
const initialized = new Set();
function route() {
  // Older saved links open the same scene with its explanation.
  const key = location.hash.slice(1).replace(/^solution-/, 'lesson-');
  const reading = course.findIndex(([, id]) => key === 'topic-' + id);
  const sectionKey = reading >= 0 ? 'learn' : key;
  const browse = sectionKey === 'learn' || Object.hasOwn(browseSections, key);
  const previous = active;
  if (dialog.open) dialog.close();
  if (byId('workbench').classList.contains('expanded')) expand();
  assistant.reset();
  cssEditor.reset();
  for (const section of Object.keys(browseSections)) byId(section).hidden = section !== key;
  byId('learn').hidden = key !== 'learn';
  byId('reader').hidden = reading < 0;
  byId('reader-preview').replaceChildren();
  byId('workbench').hidden = browse;
  byId('classroom').hidden = true;
  byId('store').hidden = byId('slides').hidden = browse;
  for (const item of byId('sections').children) {
    if (browse ? item.hash === '#' + sectionKey : item.id === 'edit-link') item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  if (browse) {
    if (reading >= 0) renderLesson(reading);
    else if (key === 'learn') buildCourse();
    else if (!initialized.has(key)) {
      browseSections[key]();
      initialized.add(key);
    }
    const title = byId((reading >= 0 ? 'reader' : key) + '-title').textContent;
    document.title = key === 'learn' ? title : title + ' · MathWidgets';
    window.scrollTo(0, 0);
    return;
  }

  const goal = key.startsWith('lesson-') ? key.slice(7) : key;
  active = projects.has(goal) || Object.hasOwn(examples, goal) ? goal : 'rose-lab';
  const paths = ['path-draw', 'path-measure', 'path-reflect', 'shortest-path'];
  const stage = paths.indexOf(active);
  const lessonId = stage >= 0 ? 'shortest-path' : active;
  lesson = key.startsWith('lesson-') ? course.findIndex(item => item[1] === lessonId) : -1;
  byId('edit-link').href = lesson < 0 ? '#' + active : lessonLink(active);
  byId('steps').hidden = stage < 0;
  stages.forEach((el, index) => {
    el.href = '#' + (lesson < 0 ? '' : 'lesson-') + paths[index];
    if (stage === index) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  const scene = examples[active];
  setTitle();
  courseHeader();
  byId('topic').textContent = lesson >= 0 ? course[lesson][0] : scene?.[1] ?? 'My scenes';
  if (lesson >= 0 && active === lessonId) lessonText('prompt', lessons[lessonId].prompt);
  else byId('prompt').textContent = scene?.[2] ?? 'Edit your JavaScript and press Run to update this scene.';
  if (previous !== active) {
    if (!projects.has(active) || focusBlank || !projects.get(active).saved) cssEditor.select('js');
    cssEditor.load(cssDrafts.get(active) ?? originalCss());
    load(drafts.get(active) ?? original());
    if (focusBlank) {
      focusBlank = false;
      const pos = code.value.lastIndexOf('\n}');
      code.focus();
      code.setSelectionRange(pos, pos);
    }
    if (stage > 0 && paths.includes(previous)) {
      code.scrollTop = code.scrollHeight;
      align();
    }
  }
  status();
  window.scrollTo(0, 0);
}
async function copyText(value, language = 'JavaScript') {
  try { await navigator.clipboard.writeText(value); }
  catch {
    const temp = make('textarea');
    temp.style.cssText = 'position:fixed;left:-9999px';
    temp.value = value;
    document.body.append(temp);
    temp.select();
    const copied = document.execCommand('copy');
    temp.remove();
    if (!copied) return notice('Select the code and copy it with your keyboard.');
  }
  notice(language + ' copied.');
}
function saveLibrary() { download('math-widgets.js', library, 'text/javascript'); }
byId('copy').onclick = () => cssEditor.language === 'css' ? copyText(cssCode.value, 'CSS') : copyText(code.value);
byId('library').onclick = saveLibrary;
byId('save-source').onclick = () => cssEditor.language === 'css'
  ? download(pageCssName(filename(), currentThemeFile()), cssCode.value, 'text/css')
  : download(filename() + '.js', code.value, 'text/javascript');
byId('save').onclick = () => download(filename() + '.html',
  documentFor(code.value, false, cssCode.value, currentThemeFile()), 'text/html');

readProjects();
window.addEventListener('hashchange', route);
route();
