import { read } from './values.mjs';

// Build semantic MathML directly so even interpolated text stays text.
const greek = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ',
  mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
  upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
  Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
};
const operators = {
  cdot: '⋅', times: '×', div: '÷', pm: '±', mp: '∓', circ: '∘', approx: '≈',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', equiv: '≡', sim: '∼',
  to: '→', rightarrow: '→', in: '∈', notin: '∉', infty: '∞', dots: '…', cdots: '⋯',
  angle: '∠', perp: '⊥', parallel: '∥', partial: '∂', nabla: '∇', prime: '′',
  sum: '∑', prod: '∏', int: '∫', vert: '|', Vert: '‖', '|': '‖', '{': '{', '}': '}'
};
const functions = new Set('sin cos tan cot sec csc arcsin arccos arctan log ln exp min max lim'.split(' '));
const spaces = { ',': '.167em', ':': '.222em', ';': '.278em', ' ': '.33em', quad: '1em', qquad: '2em' };
const mathNS = 'http://www.w3.org/1998/Math/MathML';

export function mathNodes(doc) {
  return function node(tag, ...items) {
    const el = doc.createElementNS(mathNS, tag);
    if (typeof items[0] === 'string') el.textContent = items[0];
    else if (items.length) el.append(...items);
    return el;
  };
}

// The optional MathJax script upgrades this element, including existing scenes.
export function formulaBox(doc, math, inline = false) {
  const box = doc.createElement('math-widgets-formula');
  box.setAttribute('part', inline ? 'inline-math' : 'formula');
  math.setAttribute('display', inline ? 'inline' : 'block');
  box.append(math);
  return box;
}

const isNumber = token => /^\.?\d/.test(token);
const tokenize = source => source.match(/\\[a-zA-Z]+|\\.|\d+(?:\.\d+)?|\.\d+|./gsu) ?? [];

function parse(node, tokens, numbers) {
  let i = 0, upright = false;
  function letter(text) {
    const item = node('mi', text);
    if (upright) item.setAttribute('mathvariant', 'normal');
    return item;
  }
  function error(message, index = i) {
    const column = tokens.slice(0, index).join('').length + 1;
    throw new SyntaxError('s.math at character ' + column + ' — ' + message);
  }
  function next() {
    while (i < tokens.length && /^\s$/.test(tokens[i])) i++;
    return tokens[i];
  }
  function group(command) {
    if (next() !== '{') error('Expected a group in braces after ' + command + '.');
    i++;
    const contents = row();
    if (next() !== '}') error('Missing closing brace }.');
    i++;
    return contents;
  }
  function atom() {
    const part = next();
    if (!part || part === '}' || part === '^' || part === '_') error('Expected a symbol or a group in braces.');
    if (part === '{') return group(part);
    i++;
    if (isNumber(part)) {
      const number = node('mn', part);
      numbers?.set(i - 1, number);
      return number;
    }
    if (/^\p{L}$/u.test(part)) return letter(part);
    if (!part.startsWith('\\')) return node('mo', part === '-' ? '−' : part);

    const name = part.slice(1);
    if (Object.hasOwn(greek, name)) return letter(greek[name]);
    if (Object.hasOwn(operators, name)) return node('mo', operators[name]);
    if (functions.has(name)) return node('mi', name);
    if (Object.hasOwn(spaces, name)) {
      const space = node('mspace');
      space.setAttribute('width', spaces[name]);
      return space;
    }
    if (name === 'mathrm') {
      const previous = upright;
      upright = true;
      const letters = group(part);
      upright = previous;
      return letters;
    }
    if (name === 'frac') return node('mfrac', group(part), group(part));
    if (name === 'sqrt') return node('msqrt', group(part));
    if (name === 'vec' || name === 'overline') {
      const mark = node('mo', name === 'vec' ? '→' : '¯');
      mark.setAttribute('stretchy', 'true');
      const result = node('mover', group(part), mark);
      result.setAttribute('accent', 'true');
      return result;
    }
    if (name === 'text') {
      if (next() !== '{') error('Expected text in braces.');
      const start = ++i;
      while (i < tokens.length && tokens[i] !== '}') i++;
      if (i === tokens.length) error('Missing closing brace } for text.');
      return node('mtext', tokens.slice(start, i++).join(''));
    }
    error('Unknown command ' + part + '.', i - 1);
  }

  function row() {
    const result = node('mrow');
    while (next() && next() !== '}') {
      const base = atom();
      let sub, sup;
      while (next() === '_' || next() === '^') {
        const lower = tokens[i] === '_';
        if (lower ? sub : sup) error('Duplicate script. Put the entire script in braces.');
        i++;
        if (lower) sub = atom();
        else sup = atom();
      }
      const limits = (sub || sup) && ['∑', '∏', 'lim'].includes(base.textContent);
      if (sub && sup) result.append(node(limits ? 'munderover' : 'msubsup', base, sub, sup));
      else if (sub) result.append(node(limits ? 'munder' : 'msub', base, sub));
      else if (sup) result.append(node(limits ? 'mover' : 'msup', base, sup));
      else result.append(base);
    }
    return result;
  }
  const result = row();
  if (next()) error('Unexpected closing brace }.');
  return result;
}

// Use the same TeX notation for inline prose and live scene formulas.
export function inlineMath(source, doc = document) {
  const node = mathNodes(doc);
  return node('math', parse(node, tokenize(source)));
}

// Control names and SVG titles need a text equivalent, including operators
// such as radicals and fraction bars that have no MathML text of their own.
function mathName(node) {
  if (!node.children.length) return node.textContent;
  const parts = Array.from(node.children, mathName);
  const [base, sub, sup] = parts;
  switch (node.localName) {
    case 'msqrt': return '√(' + base + ')';
    case 'mfrac': return '(' + base + ')/(' + sub + ')';
    case 'mover':
      if (node.getAttribute('accent') === 'true') return parts.join('');
      return base + '^(' + sub + ')';
    case 'msup': return base + '^' + sub;
    case 'munder': return base + '_(' + sub + ')';
    case 'munderover': return base + '_(' + sub + ')^(' + sup + ')';
    case 'msub': return base + '_' + sub;
    case 'msubsup': return base + '_' + sub + '^' + sup;
    default: return parts.join('');
  }
}

// Typeset a label once, returning its plain name for related controls.
// Keep prices like "$5 to $10", doubled dollars and incomplete math literal.
export function labelText(doc, value, target) {
  const text = String(value ?? '');
  if (!text.includes('$')) {
    if (target) target.textContent = text;
    return text;
  }
  const parts = [];
  let start = 0;
  const delimiters = /\\\$|\$\$|\$([^\s$](?:[^$\r\n]*[^\s$])?)\$(?![$\d])/g;
  const name = text.replace(delimiters, (token, source, index) => {
    if (target && index > start) parts.push(text.slice(start, index));
    start = index + token.length;
    if (source) {
      try {
        const math = inlineMath(source, doc);
        if (target) parts.push(formulaBox(doc, math, true));
        return mathName(math);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
    }
    const literal = token === '\\$' ? '$' : token;
    if (target) parts.push(literal);
    return literal;
  });
  if (target) target.replaceChildren(...parts, text.slice(start));
  return name;
}

export function createMath(w) {
  const doc = w.host.ownerDocument;
  const node = mathNodes(doc);
  return function math(source, ...args) {
    // Tagged templates keep TeX backslashes and re-read live substitutions.
    const tagged = Array.isArray(source?.raw);
    const { color, size, label } = tagged ? {} : args[0] ?? {};
    const math = node('math');
    const box = formulaBox(doc, math);
    if (color) box.style.color = color;
    if (size !== undefined) {
      if (!Number.isFinite(size) || size <= 0) throw new RangeError('Formula size must be positive in pixels.');
      box.style.fontSize = size + 'px';
    }
    if (label) math.setAttribute('aria-label', label);
    let previous, tokens, numbers;
    function render() {
      const value = tagged ? String.raw(source, ...args.map(read)) : read(source);
      if (typeof value !== 'string') throw new TypeError('s.math needs a string or a function returning one.');
      if (value === previous) return;
      if (/[\b\f\v]/.test(value)) {
        throw new SyntaxError('JavaScript interpreted a backslash. Write commands with backticks, e.g. s.math`\\frac{1}{2}`.');
      }
      const next = tokenize(value);
      // Slider updates often change just the digits. Only patch actual <mn>
      // tokens, never numbers inside \text or a partially parsed expression.
      if (tokens?.length === next.length &&
          next.every((part, i) => part === tokens[i] || (numbers.has(i) && isNumber(part)))) {
        for (const [i, element] of numbers) {
          if (next[i] !== tokens[i]) element.textContent = next[i];
        }
      } else {
        const fresh = new Map();
        math.replaceChildren(parse(node, next, fresh));
        numbers = fresh;
      }
      tokens = next;
      previous = value;
    }
    if (tagged ? args.length : typeof source !== 'string') w.watch(render);
    else render();
    return w.view(box);
  };
}
