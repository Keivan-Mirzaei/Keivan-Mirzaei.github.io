import { setAttribute, setText, styleable } from './parts.mjs';

// Validate the total before allocating elements or calling any user factories.
export function checkSize(count) {
  if (count > 10000) throw new RangeError('Use at most 10000 items in one grid, row or column.');
}

export function createGrid(api, { rows, columns, label, cell, onSelect }) {
  if (!Number.isInteger(rows) || !Number.isInteger(columns) || rows < 1 || columns < 1) {
    throw new RangeError('Grid rows and columns must be positive integers.');
  }
  checkSize(rows * columns);
  if (typeof cell !== 'function' || typeof onSelect !== 'function') {
    throw new TypeError('An interactive grid needs cell(row, column) and onSelect(row, column) functions.');
  }

  const doc = api.root.ownerDocument;
  const board = doc.createElement('div');
  board.className = 'mw-grid';
  board.setAttribute('part', 'grid');
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', label || 'Board');
  board.style.setProperty('--mw-columns', columns);
  const buttons = [];
  let tabStop = 0;

  for (let index = 0; index < rows * columns; index++) {
    const row = Math.floor(index / columns);
    const col = index % columns;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'mw-cell';
    button.setAttribute('part', 'cell');
    button.tabIndex = index === 0 ? 0 : -1;
    button.addEventListener('focus', () => {
      buttons[tabStop].tabIndex = -1;
      button.tabIndex = 0;
      tabStop = index;
    });
    button.addEventListener('click', () => api.act(() => onSelect(row, col)));
    button.addEventListener('keydown', event => {
      let next = index;
      switch (event.key) {
        case 'ArrowUp': if (row > 0) next -= columns; break;
        case 'ArrowDown': if (row < rows - 1) next += columns; break;
        case 'ArrowLeft': if (col > 0) next--; break;
        case 'ArrowRight': if (col < columns - 1) next++; break;
        case 'Home': next = index - col; break;
        case 'End': next = index - col + columns - 1; break;
        default: return;
      }
      event.preventDefault();
      event.stopPropagation();
      buttons[next].focus();
    });
    buttons.push(button);
    board.append(button);
  }

  api.root.append(board);
  api.watch(() => {
    buttons.forEach((button, index) => {
      const row = Math.floor(index / columns);
      const col = index % columns;
      const state = cell(row, col);
      setText(button, state.text);
      setAttribute(button, 'aria-label', state.label ?? `Row ${row + 1}, column ${col + 1}`);
      setAttribute(button, 'aria-pressed', typeof state.active === 'boolean' ? state.active : null);
    });
  });
  return styleable(board);
}
