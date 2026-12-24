import { labelText } from './math.mjs';
import { setAttribute } from './parts.mjs';

// Keep the select as the value and event source, including for existing
// widgets that use control.input. Older browsers can use it directly.
export function presentChoices({ element: row, input }, values, segmented, id, { part, watch, onConnect, onDisabled }) {
  const doc = input.ownerDocument;
  const caption = row.children[0];
  const name = input.getAttribute('aria-label');
  row.dataset.picker = segmented ? 'segments' : 'menu';
  if (!segmented && typeof input.showPopover !== 'function') {
    caption.htmlFor = input.id = id;
    return;
  }

  input.hidden = true;
  input.removeAttribute('part');
  function choose(index) {
    if (input.disabled || input.value === values[index]) return;
    input.value = values[index];
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const picker = { doc, row, caption, name, id, values, part, choose, onConnect };
  const { update, disable } = segmented ? segments(picker) : dropdown(picker);
  let last;
  watch(() => {
    if (last === input.value) return;
    last = input.value;
    update(values.indexOf(last));
  });
  onDisabled(input, disable);
}

function segments({ doc, row, caption, name, id, values, part, choose }) {
  const group = part('div', 'choices', row);
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', name);
  group.style.setProperty('--mw-count', values.length);
  const radios = values.map((value, i) => {
    const label = part('label', 'choice-option', group);
    const radio = part('input', 'input', label);
    radio.type = 'radio';
    radio.name = id;
    radio.id = id + '-' + i;
    radio.value = value;
    const text = doc.createElement('span');
    label.append(text);
    radio.setAttribute('aria-label', labelText(doc, value, text));
    radio.addEventListener('input', event => {
      event.stopPropagation();
      if (radio.checked) choose(i);
    });
    return radio;
  });
  return {
    update(index) {
      radios.forEach((radio, i) => { radio.checked = i === index; });
      caption.htmlFor = radios[index]?.id ?? '';
      group.style.setProperty('--mw-index', index);
    },
    disable(disabled) { for (const radio of radios) radio.disabled = disabled; }
  };
}

function dropdown({ doc, row, caption, name, id, values, part, choose, onConnect }) {
  const win = doc.defaultView;
  const viewport = win.visualViewport;
  const button = part('button', 'menu-button', row);
  const text = doc.createElement('span');
  button.append(text);
  const menu = part('div', 'menu', row);
  caption.htmlFor = button.id = id;
  button.type = 'button';
  button.setAttribute('part', 'input menu-button');
  button.setAttribute('role', 'combobox');
  button.setAttribute('aria-label', name);
  button.setAttribute('aria-expanded', 'false');
  menu.id = id + '-list';
  menu.popover = 'auto';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', name);
  button.setAttribute('aria-controls', menu.id);
  button.setAttribute('popovertarget', menu.id);
  const items = values.map((value, i) => {
    const item = part('div', 'menu-option', menu);
    item.id = id + '-' + i;
    item.setAttribute('role', 'option');
    const label = doc.createElement('span');
    item.append(label);
    item.setAttribute('aria-label', labelText(doc, value, label));
    item.addEventListener('mousedown', event => event.preventDefault());
    item.addEventListener('click', () => commit(i));
    return item;
  });

  // The top layer keeps the list visible in clipped slides and sidebars.
  function place() {
    const box = button.getBoundingClientRect();
    // Pinch zoom and an on-screen keyboard can shrink the visible area.
    const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
    const right = left + (viewport?.width ?? win.innerWidth);
    const bottom = top + (viewport?.height ?? win.innerHeight);
    const width = Math.min(box.width, right - left - 16);
    menu.style.width = width + 'px';
    menu.style.left = Math.max(left + 8, Math.min(box.left, right - width - 8)) + 'px';
    const below = bottom - box.bottom - 14;
    const above = box.top - top - 14;
    const up = menu.scrollHeight + 2 > below && above > below;
    menu.style.maxHeight = Math.max(0, up ? above : below) + 'px';
    menu.style.top = (up ? box.top - 6 - menu.offsetHeight : box.bottom + 6) + 'px';
  }

  let selected, active, open = false;
  function highlight(index) {
    items[active]?.removeAttribute('data-active');
    active = Math.max(0, Math.min(index, items.length - 1));
    const item = items[active];
    item.setAttribute('data-active', '');
    button.setAttribute('aria-activedescendant', item.id);
    if (menu.scrollHeight > menu.clientHeight) item.scrollIntoView({ block: 'nearest' });
  }
  function show() {
    if (open) return;
    button.focus({ preventScroll: true });
    menu.showPopover();
    open = true;
    button.setAttribute('aria-expanded', 'true');
    place();
    highlight(selected);
    win.addEventListener('resize', place);
    win.addEventListener('scroll', place, true);
    viewport?.addEventListener('resize', place);
    viewport?.addEventListener('scroll', place);
  }
  function close() { if (open) menu.hidePopover(); }
  function reset() {
    open = false;
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    win.removeEventListener('resize', place);
    win.removeEventListener('scroll', place, true);
    viewport?.removeEventListener('resize', place);
    viewport?.removeEventListener('scroll', place);
  }
  menu.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed') reset();
  });
  // Detaching a widget hides its popover without firing beforetoggle.
  onConnect(() => reset);
  function commit(index) {
    close();
    button.focus({ preventScroll: true });
    choose(index);
  }
  button.addEventListener('click', event => {
    event.preventDefault();
    if (open) close();
    else show();
  });
  button.addEventListener('keydown', event => {
    const key = event.key;
    if (event.ctrlKey || event.metaKey || event.isComposing) return;
    if (key === 'Tab') return close();
    if (key === 'Escape' && open) close();
    else if (key === 'Enter' || key === ' ') {
      if (open) commit(active);
      else show();
    } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) {
      show();
      if (key === 'Home' || key === 'End') highlight(key === 'Home' ? 0 : items.length - 1);
      else highlight(active + (key === 'ArrowDown' ? 1 : -1));
    } else if (key.length === 1) {
      // Repeated initials cycle through matching labels, including inline math.
      const matches = item => item.getAttribute('aria-label').toLowerCase().startsWith(key.toLowerCase());
      const item = (open && items.slice(active + 1).find(matches)) || items.find(matches);
      if (!item) return;
      show();
      highlight(items.indexOf(item));
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });
  return {
    update(index) {
      selected = index;
      labelText(doc, values[index], text);
      items.forEach((item, i) => setAttribute(item, 'aria-selected', i === index));
      if (open) highlight(index);
    },
    disable(disabled) {
      if (disabled) close();
      button.disabled = disabled;
    }
  };
}
