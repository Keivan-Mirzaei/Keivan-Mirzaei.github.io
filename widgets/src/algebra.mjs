import { styleable } from './parts.mjs';
import { formulaBox, mathNodes } from './math.mjs';

export function renderMatrix(s, register, matrix, { label } = {}) {
  const doc = s.host.ownerDocument;
  const node = mathNodes(doc);
  const cells = Array.from({ length: 4 }, () => node('mn'));
  const row = i => node('mtr', node('mtd', cells[i]), node('mtd', cells[i + 1]));
  const prefix = label ? [node('mi', String(label)), node('mo', '=')] : [];
  const table = node('mtable', row(0), row(2));
  const math = node('math', node('mrow', ...prefix, node('mo', '['), table, node('mo', ']')));
  math.setAttribute('part', 'matrix');
  const box = formulaBox(doc, math);
  const previous = [];
  s.watch(() => {
    const rows = matrix.rows;
    for (let i = 0; i < cells.length; i++) {
      const n = rows[Math.floor(i / 2)][i % 2];
      if (n === previous[i]) continue;
      previous[i] = n;
      const text = String(Number(n.toPrecision(6))).replaceAll('-', '−');
      if (cells[i].textContent !== text) cells[i].textContent = text;
    }
  });
  s.view(box);
  return register(styleable({ element: box }, box), [box]);
}
