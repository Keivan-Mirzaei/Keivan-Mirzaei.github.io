import calgary from './theme-css.mjs';

const defaultTheme = 'calgary';

function themeName(name) {
  if (typeof name !== 'string') return;
  if (name === 'default' || name.toLowerCase() === defaultTheme) return defaultTheme;
  // Only explicit CSS paths can start a network request.
  if (name !== name.trim() || /[\u0000-\u001f\\]/.test(name)) return;
  if (/^[a-z][a-z\d+.-]*:/i.test(name) && !/^(https?|file):\/\//i.test(name)) return;
  if (/\.css$/i.test(name.split(/[?#]/, 1)[0])) return name;
}

export function createTheme(host, style) {
  let preferred = defaultTheme;
  let active = defaultTheme;
  let currentLink, pending;
  style.textContent = calgary;

  function commit(name, css, link) {
    currentLink?.remove();
    currentLink = link;
    style.textContent = calgary + css;
    if (link) link.media = 'all';
    host.setAttribute('data-mw-theme', name);
    active = name;
  }

  function apply() {
    const name = themeName(host.getAttribute('theme')) ?? preferred;
    if (host.getAttribute('data-mw-theme') !== active) host.setAttribute('data-mw-theme', active);
    if (pending?.name === name) return;
    if (pending) {
      const stale = pending.link;
      pending = undefined;
      stale.remove();
    }
    if (active === name) return;
    if (name === defaultTheme) {
      commit(name, '');
      return;
    }

    const doc = host.ownerDocument;
    // Studio can supply a file selected by the author in a local template.
    // Its text is scoped to this shadow root, just like a linked stylesheet.
    const saved = doc.getElementById?.('mw-theme:' + name);
    if (saved?.localName === 'template') {
      commit(name, saved.content.textContent);
      return;
    }

    // Keep the last working sheet visible until its replacement is ready.
    const link = doc.createElement('link');
    pending = { name, link };
    link.rel = 'stylesheet';
    link.media = 'not all';
    link.href = name;
    link.addEventListener('load', () => {
      if (pending?.link !== link) return;
      pending = undefined;
      commit(name, '', link);
    });
    link.addEventListener('error', () => {
      if (pending?.link !== link) return;
      pending = undefined;
      link.remove();
      const message = 'Could not load widget theme "' + name + '". Check the CSS path relative to the page.';
      const event = new CustomEvent('themeerror', {
        detail: { theme: name, message }, bubbles: true, composed: true, cancelable: true
      });
      if (host.dispatchEvent(event)) console.warn(message);
    });
    host.shadowRoot.append(link);
  }

  function theme(name) {
    if (name !== undefined) {
      const next = themeName(name);
      if (!next) throw new RangeError('Unknown widget theme. Use calgary or a CSS file such as ./my-theme.css.');
      preferred = next;
      apply();
    }
    return pending?.name ?? active;
  }
  return { theme, apply };
}
