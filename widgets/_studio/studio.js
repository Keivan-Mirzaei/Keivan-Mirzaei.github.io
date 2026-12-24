  const byId = id => document.getElementById(id);
  const library = byId('widget-library').textContent;
  const { sources, styles = {}, lessons } = JSON.parse(byId('sources').textContent);
  const code = byId('code');
  const cssCode = byId('css-code');
  const paint = byId('paint');
  const preview = byId('preview');
  const error = byId('error');
  const drafts = new Map();
  const cssDrafts = new Map();
  const apple = /Mac|iPhone|iPad/.test(navigator.platform);
  let active;
  let frame;
  let previewTag = null;
  let previewParts = [];
  let noticeTimer;

  function notice(text) {
    clearTimeout(noticeTimer);
    byId('notice').textContent = text;
    noticeTimer = setTimeout(() => { byId('notice').textContent = ''; }, 3000);
  }

  // The editor is a normal text area. Mirror its exact text for highlighting,
  // escaping the source before any markup can reach the surrounding document.
  const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const token = /\/\/.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:class|const|let|var|return|new|true|false|for|if|else|function|of|get|this|MathWidgets|async|await)\b|=>|\b\d+(?:\.\d+)?\b|[\w$]+(?=\s*\()/g;
  function highlight() {
    paint.innerHTML = code.value.split('\n').map(line => {
      let html = '';
      let cursor = 0;
      for (const match of line.matchAll(token)) {
        const word = match[0];
        let kind = 'keyword';
        if (word.startsWith('//')) kind = 'comment';
        else if (/^['"`]/.test(word)) kind = 'string';
        else if (/^\d/.test(word)) kind = 'number';
        else if (line.slice(match.index + word.length).trimStart().startsWith('(')) kind = 'function';
        html += escape(line.slice(cursor, match.index)) + '<span class="' + kind + '">' + escape(word) + '</span>';
        cursor = match.index + word.length;
      }
      return '<span class="line">' + (html + escape(line.slice(cursor)) || ' ') + '</span>';
    }).join('');
    align();
  }
  function align() {
    paint.scrollTop = code.scrollTop;
    paint.scrollLeft = code.scrollLeft;
  }

  function run() {
    assistant.reset();
    cssEditor.reset();
    previewTag = null;
    previewParts = [];
    lastRun = code.value;
    paint.querySelector('.issue')?.classList.remove('issue');
    error.hidden = true;
    error.textContent = '';
    const blank = /^MathWidgets\.scene\('[^']+', s => \{\s*(?:s\.theme\('[^'\n]+'\);\s*)?\}\);$/.test(lastRun.trim());
    byId('blank-tip').hidden = !blank;
    preview.hidden = blank;
    const next = document.createElement('iframe');
    next.title = currentTitle();
    next.setAttribute('sandbox', 'allow-scripts');
    next.style.height = frame?.style.height || '280px';
    const themeFile = currentThemeFile();
    showThemeFile(themeFile?.path);
    next.srcdoc = documentFor(code.value, true, cssCode.value, themeFile);
    frame = next;
    preview.replaceChildren(frame);
    status();
  }
  function updateStyles() {
    frame?.contentWindow?.postMessage({ type: 'scene-css', css: cssCode.value }, '*');
  }
  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || !event.data) return;
    const { type, height, message } = event.data;
    if (type === 'scene-ready') {
      const { tag, parts } = event.data;
      if (typeof tag === 'string' && /^[a-z][a-z0-9._-]*-[a-z0-9._-]+$/.test(tag)) previewTag = tag;
      if (Array.isArray(parts)) previewParts = parts.filter(p => typeof p === 'string' && /^[-\w]+$/.test(p));
      cssEditor.refresh();
      // An edit can arrive while the browser is still loading the new frame.
      updateStyles();
    } else if (type === 'theme-needed' && typeof event.data.path === 'string') {
      showThemeFile(event.data.path);
    } else if (type === 'scene-size' && Number.isFinite(height)) {
      frame.style.height = Math.min(3000, Math.max(1, height)) + 'px';
    } else if (type === 'scene-error' && error.hidden) {
      reportError(String(message).slice(0, 800), event.data.line, event.data.column);
      error.hidden = false;
      frame.style.height = '1px';
    }
  });

  function download(filename, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  code.addEventListener('input', () => {
    if (code.value === original()) drafts.delete(active);
    else drafts.set(active, code.value);
    error.hidden = true;
    status();
    highlight();
  });
  code.addEventListener('scroll', align);
  code.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      run();
    }
  });
  byId('run').addEventListener('click', run);
  byId('first-point').addEventListener('click', () => {
    if (code.value !== lastRun || byId('blank-tip').hidden) return;
    cssEditor.select('js');
    const source = lastRun.replace(/\s*\}\);\s*$/, "\n  const P = MathWidgets.point(0, 1);\n  s.attach(P, { label: 'P' }).draggable();\n});\n");
    code.value = source;
    code.dispatchEvent(new Event('input'));
    run();
    code.focus();
    const end = source.indexOf('\n}');
    code.setSelectionRange(end, end);
  });
  byId('restore').addEventListener('click', () => {
    if (cssEditor.language === 'css') {
      cssDrafts.delete(active);
      cssEditor.load(originalCss());
      updateStyles();
      status();
      notice('Stylesheet restored.');
      return;
    }
    drafts.delete(active);
    load(original());
    notice(projects.get(active)?.saved ? 'Saved scene restored.' : 'Original scene restored.');
  });
  function expand() {
    const wide = byId('workbench').classList.toggle('expanded');
    const button = byId('expand');
    button.setAttribute('aria-pressed', wide);
    button.setAttribute('aria-label', button.title = wide ? 'Show editor' : 'Expand preview');
    button.querySelector('path').setAttribute('d', wide
      ? 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5'
      : 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5');
  }
  byId('expand').addEventListener('click', expand);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && byId('workbench').classList.contains('expanded')) expand();
  });
