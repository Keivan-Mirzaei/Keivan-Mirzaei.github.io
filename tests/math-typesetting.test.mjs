import test from 'node:test';
import assert from 'node:assert/strict';
import { createMath, labelText } from '../widgets/src/math.mjs';

// Keep the parser tests independent of fonts and browser layout.
function fixture() {
  class Element {
    constructor(ns, name) {
      this.namespaceURI = ns;
      this.localName = name;
      this.children = [];
      this.attributes = {};
      this.style = {};
    }
    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return this.attributes[name] ?? null; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    set textContent(value) { this.text = value; }
    get textContent() { return this.text ?? this.children.map(child => child.textContent).join(''); }
  }
  const ownerDocument = {
    createElement: tag => new Element(null, tag),
    createElementNS: (ns, tag) => new Element(ns, tag)
  };
  const reactions = [];
  const math = createMath({
    host: { ownerDocument },
    watch(effect) { reactions.push(effect); effect(); },
    view: el => el
  });
  return { math, ownerDocument, refresh() { for (const effect of reactions) effect(); } };
}
const names = element => element.children.map(item => item.localName);

test('math creates display MathML and exposes a styleable formula container', () => {
  const { math } = fixture();
  const box = math('a^2 + b^2 = c^2', { size: 24, color: 'blue', label: 'Pythagorean theorem' });
  assert.equal(box.localName, 'math-widgets-formula');
  assert.equal(box.attributes.part, 'formula');
  assert.deepEqual(box.style, { fontSize: '24px', color: 'blue' });
  const [display] = box.children;
  assert.equal(display.namespaceURI, 'http://www.w3.org/1998/Math/MathML');
  assert.equal(display.localName, 'math');
  assert.deepEqual(display.attributes, { display: 'block', 'aria-label': 'Pythagorean theorem' });
  assert.deepEqual(names(display.children[0]), ['msup', 'mo', 'msup', 'mo', 'msup']);
  assert.deepEqual(names(display.children[0].children[0]), ['mi', 'mn']);
});

test('raw math templates preserve backslashes and nest groups, scripts and roots', () => {
  const { math } = fixture();
  const box = math`\frac{\sqrt{x^{2}_i + y_i^2}}{\sigma} \approx -0.125`;
  const row = box.children[0].children[0];
  assert.deepEqual(names(row), ['mfrac', 'mo', 'mo', 'mn']);
  assert.equal(row.textContent, 'xi2+yi2σ≈−0.125');
  const [top] = row.children[0].children;
  assert.deepEqual(names(top), ['msqrt']);
  assert.deepEqual(names(top.children[0].children[0]), ['msubsup', 'mo', 'msubsup']);
});

test('upright letters stay inside their mathrm group', () => {
  const { math } = fixture();
  const [row] = math`D_{\mathrm{KL}}(P\parallel Q)`.children[0].children;
  const [subscript, , p] = row.children;
  const [d, sub] = subscript.children;
  const [k, l] = sub.children[0].children;
  assert.equal(row.textContent, 'DKL(P∥Q)');
  assert.deepEqual([d, k, l, p].map(node => node.attributes.mathvariant),
    [undefined, 'normal', 'normal', undefined]);
});

test('inline labels keep limits, roots and fraction bars in their accessible name', () => {
  const { ownerDocument } = fixture();
  const label = ownerDocument.createElement('label');
  const name = labelText(ownerDocument, String.raw`RMS $\sqrt{\frac{\sum_{i=1}^n x_i^2}{n}}$`, label);
  assert.equal(name, 'RMS √((∑_(i=1)^(n)x_i^2)/(n))');
  const box = label.children[1];
  assert.equal(box.attributes.part, 'inline-math');
  assert.equal(box.children[0].attributes.display, 'inline');
  assert.equal(labelText(ownerDocument, String.raw`$\lim_{x\to0} x$`), 'lim_(x→0)x');
  assert.equal(labelText(ownerDocument, String.raw`$\vec{v}$`), 'v→');
});

test('summation, functions, accents and text stay semantic and text stays inert', () => {
  const { math } = fixture();
  const text = '<b>never markup</b>';
  const box = math`\sum_{i=1}^n \cos(\theta_i)\quad \vec{u} \cdot \overline{AB} \text{${text}}`;
  const row = box.children[0].children[0];
  assert.deepEqual(names(row), ['munderover', 'mi', 'mo', 'msub', 'mo', 'mspace', 'mover', 'mo', 'mover', 'mtext']);
  assert.equal(row.children.at(-1).textContent, text);
  assert.equal(row.children.at(-1).children.length, 0);
});

test('source functions, bindings and getter substitutions update only when the result changes', () => {
  const { math, refresh } = fixture();
  const x = { value: 2 };
  const first = math(() => 'x = ' + x.value);
  const second = math`${x}^2 = ${() => x.value ** 2}`;
  const original = second.children[0].children[0];
  refresh();
  assert.equal(second.children[0].children[0], original);
  assert.equal(second.textContent, '22=4');
  x.value = 5;
  refresh();
  assert.equal(first.textContent, 'x=5');
  assert.equal(second.textContent, '52=25');
  assert.equal(second.children[0].children[0], original);
});

test('live math reuses numbers but reparses signs, text, and other syntax atomically', () => {
  const { math, refresh } = fixture();
  let source = '\\frac{2}{3} + .2 \\text{Step 1}';
  const display = math(() => source).children[0];
  const row = display.children[0];
  const fraction = row.children[0];
  source = '\\frac{10}{11} + 0.3 \\text{Step 1}';
  refresh();
  assert.equal(display.children[0], row);
  assert.equal(fraction.children[0].textContent, '10');
  assert.equal(fraction.children[1].textContent, '11');
  source = '\\frac{11}{12} + 0.3 \\text{Step 2}';
  refresh();
  assert.equal(display.textContent, '1112+0.3Step 2');
  source = '-.5';
  refresh();
  const signed = display.children[0];
  assert.deepEqual(names(signed), ['mo', 'mn']);
  source = '-10}';
  assert.throws(refresh, /closing brace/);
  assert.equal(display.textContent, '−.5');
  source = '-2';
  refresh();
  assert.equal(display.children[0], signed);
  assert.equal(display.textContent, '−2');
  source = '-.';
  refresh();
  assert.deepEqual(names(display.children[0]), ['mo', 'mo']);
});

test('math reports incomplete groups, scripts, invalid options and unsupported commands', () => {
  const { math } = fixture();
  assert.throws(() => math`\frac{1}`, /Expected a group/);
  assert.throws(() => math`\sqrt{x`, /Missing closing brace/);
  assert.throws(() => math('x}'), /Unexpected closing brace/);
  assert.throws(() => math('x^'), /Expected a symbol/);
  assert.throws(() => math('x^2^3'), /Duplicate script/);
  assert.throws(() => math`\unknown{x}`, /character 1 .*Unknown command/);
  assert.throws(() => math`\constructor`, /Unknown command/);
  assert.throws(() => math('\frac{1}{2}'), /backticks/);
  assert.throws(() => math('x', { size: 0 }), RangeError);
  assert.throws(() => math(null), TypeError);
});
