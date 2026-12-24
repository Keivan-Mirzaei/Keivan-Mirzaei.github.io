// Infer common MathWidgets chains from the text up to the caret. Never run
// student code for suggestions. The only execution happens in the preview.
const assistMembers = new Map();
for (const entry of widgetCatalog) {
  if (!assistMembers.has(entry.type)) assistMembers.set(entry.type, new Map());
  assistMembers.get(entry.type).set(entry.name, entry);
}

function assistContext(source, cursor = source.length, explicit = false) {
  const left = source.slice(0, cursor);
  const names = new Map([['s', 'scene'], ['MathWidgets', 'library']]);
  const classes = new Set();
  const open = [];
  let type, receiver, method, assignment, prev, before, target, literal;
  let sceneName = 's';
  for (const { 0: word, index } of left.matchAll(scriptTokens)) {
    const end = index + word.length === cursor;
    if (word.startsWith('//') || word.startsWith('/*')) {
      literal = end && (word.startsWith('//') || !word.endsWith('*/'));
      continue;
    }
    if (/^['"`]/.test(word)) {
      literal = end && (word.length < 2 || !word.endsWith(word[0]));
      // These literals only rank names that the live preview actually exposes.
      if (open.at(-1)?.call?.name === 'class' && word.endsWith(word[0])) {
        classes.add(word.slice(1, -1));
      }
    }
    // Record the first argument's final inferred type, even for nested calls
    // like s.attach(f.point(1), { label: 'P' }). Avoid parsing option values.
    const frame = open.at(-1);
    if (frame?.call && (word === ',' || word === ')')) {
      if (frame.arg === 0) frame.first = type;
      else if (frame.call.name === 'attach' && type && type !== 'options') frame.multiple = true;
      frame.arg++;
    }
    if (word === 'plot' && frame?.returns === 'options' && [',', '{'].includes(prev)) {
      open.at(-2).plot = true;
    }
    if (word === '.' || word === '?.') {
      receiver = type;
      if (end && receiver) target = { receiver, prefix: '' };
      method = type = undefined;
    } else {
      if (/^[$_\p{ID_Start}]/u.test(word)) {
        if (end && receiver) target = { receiver, prefix: word };
        method = assistMembers.get(receiver)?.get(word);
        type = receiver ? (method?.property ? method.returns : null) : names.get(word);
      } else if (word.startsWith('`') && method?.name === 'math') {
        // Tagged formulas like s.math`y = x^2` return the same handle as s.math(...).
        type = method.returns;
        method = undefined;
      } else if ('([{'.includes(word)) {
        const call = word === '(' ? method : null;
        let returns = call?.returns;
        if (call?.type === 'scene' && ['play', 'select'].includes(call.name)) {
          const label = /^\s*['"`]/.test(left.slice(index + 1));
          if (label && call.name === 'play') returns = 'slider';
          if (!label && call.name === 'select') returns = 'selection';
        }
        if (word === '[' && type === 'sides') returns = 'segment';
        if (word === '[' && type === 'vertices') returns = 'derivedPoint';
        if (word === '{' && frame?.call?.name === 'attach' && frame.arg === 1) returns = 'options';
        if (word === '(' && prev === 'scene' && before === '.') {
          const setup = /^\s*['"`][^'"`\n]+['"`]\s*,\s*(?:async\s+)?(?:function\s*)?\(?\s*([\w$]+)/.exec(left.slice(index + 1));
          if (setup) {
            sceneName = setup[1];
            names.set(sceneName, 'scene');
          }
        }
        open.push({ call, assignment, returns, arg: 0 });
        method = type = assignment = undefined;
      } else if (')]}'.includes(word)) {
        const frame = open.pop();
        assignment = frame?.assignment;
        type = frame?.returns;
        if (type === 'drawing' && !frame.plot) {
          if (frame.multiple) type = undefined;
          else if (['point', 'curvePoint', 'segmentPoint', 'arcPoint'].includes(frame.first)) {
            type = frame.first + 'View';
          }
        }
        if (frame?.call?.type === 'matrix' && frame.first === 'vector') type = 'vector';
        method = null;
      } else {
        const assigning = word === '=' && left[index + 1] !== '=' && before !== '.';
        assignment = assigning && /^[$_\p{ID_Start}]/u.test(prev ?? '') ? prev : undefined;
        method = type = undefined;
      }
      receiver = undefined;
    }
    if (assignment && type !== undefined) names.set(assignment, type);
    before = prev;
    prev = word;
  }

  const hint = method ?? open.findLast(item => item.call)?.call;
  if (!target && explicit && !literal) {
    const prefix = left.match(/[\w$]*$/)[0];
    if (!left.slice(0, cursor - prefix.length).trimEnd().endsWith('.')) {
      target = { receiver: 'scene', prefix, insert: sceneName + '.' };
    }
  }
  const prefix = target?.prefix ?? '';
  const members = [...(assistMembers.get(target?.receiver)?.values() ?? [])];
  const options = members.filter(item => item.name.toLowerCase().startsWith(prefix.toLowerCase()));
  return { options, hint, members, names, classes, prefix, insert: target?.insert ?? '' };
}

function assistEdit(source, cursor, context, item) {
  const from = cursor - context.prefix.length;
  const to = cursor + source.slice(cursor).match(/^[\w$]*/)[0].length;
  const existing = /^\s*[(`]/.test(source.slice(to));
  const call = !existing && !item.property;
  const text = context.insert + item.name + (call ? '()' : '');
  const noArgs = /\((?:options|step)?\)$/.test(item.signature);
  return { from, to, text, caret: from + text.length - (call && !noArgs ? 1 : 0) };
}

function assistNearest(word, choices) {
  // Short, bounded names keep the comparison cheap even for pasted files.
  if (word.length > 40) return;
  let nearest, best = word.length < 4 ? 2 : 3;
  for (const choice of choices) {
    if (Math.abs(word.length - choice.length) >= best) continue;
    let row = Array.from({ length: word.length + 1 }, (_, i) => i), previous, last;
    for (const letter of choice) {
      const next = [row[0] + 1];
      for (let i = 0; i < word.length; ++i) {
        // Swapping two adjacent letters is one typo, as in "plto".
        const swap = i > 0 && word[i] === last && word[i - 1] === letter;
        next.push(Math.min(row[i + 1] + 1, next[i] + 1, row[i] + Number(word[i] !== letter),
          swap ? previous[i - 1] + 1 : Infinity));
      }
      previous = row;
      last = letter;
      row = next;
    }
    if (row.at(-1) < best) {
      best = row.at(-1);
      nearest = choice;
    }
  }
  return nearest === word ? undefined : nearest;
}

function suggestFix(message, source, line) {
  const text = String(message);
  const lines = source.split('\n');
  const row = lines[line - 1] ?? '';
  const start = line > 0 ? lines.slice(0, line - 1).join('\n').length + Number(line > 1) : 0;
  if (/not a function|is undefined|not a method/i.test(text)) {
    const missing = text.match(/([\w$]*)\.([\w$]+)\s+is (?:not a function|undefined|not a method)/);
    const search = (!line && missing ? source : row).matchAll(/([\w$]*)\.([\w$]+)/g);
    for (const { 0: ref, 1: owner, 2: word, index } of search) {
      if (missing && (word !== missing[2] || owner !== missing[1])) continue;
      const { members, names } = assistContext(source, start + index + ref.length);
      // Pre-release projects remain editable. Show the new method at the error
      // site without changing or executing any of the saved code.
      const ownerType = names.get(owner);
      if (ownerType === 'scene' && !members.some(entry => entry.name === word)) {
        const constructor = assistMembers.get('library').get(word);
        if (constructor) {
          const attach = word === 'point' ? owner + ".attach(P, { label: 'P' }).draggable()" :
            'Use ' + owner + '.attach(object) to draw it.';
          return 'Create the object with ' + constructor.example + '. ' + attach;
        }
      }
      if (ownerType === 'axes' && ['plot', 'parametric'].includes(word)) {
        return 'Create the curve with MathWidgets.' + (word === 'plot' ? 'graph' : word) +
          '(fn, range), then draw it with s.attach(curve).';
      }
      if (['point', 'curvePoint', 'segmentPoint', 'arcPoint'].includes(ownerType) &&
          assistMembers.get(ownerType + 'View').has(word)) {
        return 'Attach the point first, then use s.viewOf(' + owner + ').' + word + ' in this scene.';
      }
      const match = members.find(item => item.name === word);
      if (match?.property) return 'Read ' + ref + ' directly, without parentheses.';
      const correct = assistNearest(word, members.map(item => item.name));
      if (correct) return 'Did you mean ' + owner + '.' + correct + '?';
      if (owner && members.length && !match) return 'Type ' + owner + '. to see its available methods.';
    }
  }
  const unknown = text.match(/(?:^|\s)([\w$]+) is not defined|Can.t find variable:\s*([\w$]+)/i);
  if (unknown) {
    const word = unknown[1] ?? unknown[2];
    if (Object.hasOwn(Math, word)) return 'Use Math.' + word + ' in JavaScript.';
    const { names } = assistContext(source, line ? start : source.length);
    const nearest = word.length > 1 && assistNearest(word, names.keys());
    return nearest ? 'Did you mean ' + nearest + '?' : 'Define ' + word + ' before this line and check its capitalization.';
  }
  if (/valid custom element|valid element name|valid name for a custom element/i.test(text)) {
    return 'Use a lowercase tag with a hyphen, such as my-scene.';
  }
  if (/already been declared/.test(text)) return 'Rename the second declaration or update the existing variable.';
  if (/already been used|already defined/i.test(text)) return 'Use a different tag for each scene definition.';
  if (/SyntaxError|Unexpected|missing|unterminated/i.test(text)) {
    if (/unterminated|invalid or unexpected token/i.test(text)) return 'Check for a missing closing quote or a pasted curly quote.';
    if (/=>|arrow function/i.test(text) || /\s->\s/.test(row)) return 'Write an arrow function with =>, for example x => x ** 2.';
    if (/missing \)|end of (?:input|script)|expected.*[)}\]]/i.test(text)) return 'Check for a missing closing ), ] or }. A scene usually ends with });';
    return 'Check the commas, quotes and brackets on this line and the line above it.';
  }
  return '';
}

// Both languages share the same caret tracking, keyboard shortcuts and Undo.
function setupAssistant({ code, paint, panel, getContext = assistContext, getEdit = assistEdit,
  label = 'MathWidgets suggestions' }) {
  const source = code.parentElement;
  const list = document.createElement('div');
  list.id = panel.id + '-options';
  list.className = 'assist-options';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);
  list.hidden = true;
  source.append(list);
  code.setAttribute('aria-autocomplete', 'list');
  code.setAttribute('aria-controls', list.id);
  panel.classList.add('assist');
  panel.setAttribute('aria-live', 'polite');
  panel.setAttribute('aria-atomic', 'true');
  let context, index, detail, inserting = false;

  function showHelp(entry) {
    if (detail === entry) return;
    detail = entry;
    panel.replaceChildren();
    if (!entry) return;
    const signature = document.createElement('code');
    signature.textContent = entry.signature;
    const description = document.createElement('span');
    description.textContent = entry.description;
    const example = document.createElement('samp');
    example.textContent = entry.example;
    panel.append(signature, description, example);
  }

  function hideList() {
    code.removeAttribute('aria-activedescendant');
    list.hidden = true;
    context = undefined;
  }

  function reset() { hideList(); showHelp(null); }

  // Work from the existing syntax mirror so wrapped lines and scrolling use
  // precisely the same measurement as the code being edited.
  function position(followCaret = false) {
    if (list.hidden) return;
    const left = code.value.slice(0, code.selectionStart);
    const line = paint.children[left.split('\n').length - 1];
    if (!line) return reset();
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let offset = left.length - left.lastIndexOf('\n') - 1;
    let caret = line.getBoundingClientRect();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (offset <= node.length) {
        const range = document.createRange();
        range.setStart(node, offset);
        range.collapse(true);
        const rect = range.getBoundingClientRect();
        if (rect.height) caret = rect;
        break;
      }
      offset -= node.length;
    }
    const box = source.getBoundingClientRect();
    let top = caret.top - box.top, bottom = caret.bottom - box.top;
    // Showing help below a long file can reduce the available editor height.
    // Follow a newly typed member, but never fight manual scrolling.
    if (followCaret === true && (top < 0 || bottom > box.height)) {
      const old = code.scrollTop;
      code.scrollTop += top < 0 ? top - 4 : bottom - box.height + 4;
      paint.scrollTop = code.scrollTop;
      top -= code.scrollTop - old;
      bottom -= code.scrollTop - old;
    }
    const below = box.height - bottom, above = top;
    if (bottom < 0 || below < -caret.height) return reset();
    const down = below >= Math.min(190, list.scrollHeight) || below >= above;
    list.style.maxHeight = Math.max(48, Math.min(190, (down ? below : above) - 8)) + 'px';
    list.style.left = Math.max(4, Math.min(caret.left - box.left, box.width - list.offsetWidth - 6)) + 'px';
    list.style.top = (down ? bottom + 4 : top - list.offsetHeight - 4) + 'px';
  }

  function select(indexToShow) {
    const rows = list.children;
    rows[index]?.setAttribute('aria-selected', 'false');
    index = (indexToShow + rows.length) % rows.length;
    const row = rows[index];
    row.setAttribute('aria-selected', 'true');
    code.setAttribute('aria-activedescendant', row.id);
    showHelp(context.options[index]);
    position(true);
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }

  function update(suggest, explicit = false) {
    hideList();
    if (code.selectionStart !== code.selectionEnd || document.activeElement !== code) return showHelp(null);
    const state = getContext(code.value, code.selectionStart, explicit);
    if (!suggest || !state.options.length) return showHelp(state.hint);
    context = state;
    const rows = state.options.map((entry, i) => {
      const option = document.createElement('div');
      option.id = list.id + '-' + i;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.dataset.index = i;
      option.textContent = entry.name;
      const args = document.createElement('span');
      args.textContent = entry.suffix ?? (entry.property ? ' · value' : entry.signature.slice(entry.signature.indexOf('(')));
      option.append(args);
      return option;
    });
    list.replaceChildren(...rows);
    list.hidden = false;
    list.scrollTop = 0;
    select(0);
  }

  function insert({ from, to, text, caret }) {
    inserting = true;
    try {
      code.setSelectionRange(from, to);
      // Native text replacement preserves browser Undo. Fall back to the
      // textarea API when the browser does not implement insertText.
      if (!document.execCommand?.('insertText', false, text)) {
        code.setRangeText(text, from, to, 'end');
        code.dispatchEvent(new Event('input', { bubbles: true }));
      }
      code.setSelectionRange(caret, caret);
    } finally { inserting = false; }
    update(false);
  }

  function choose() {
    insert(getEdit(code.value, code.selectionStart, context, context.options[index]));
  }

  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const row = event.target.closest('[role=option]');
    if (!row || !context) return;
    index = Number(row.dataset.index);
    choose();
  });
  code.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && event.key === ' ') {
      event.preventDefault();
      update(true, true);
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape' && (detail || context)) {
      event.preventDefault();
      event.stopPropagation();
      reset();
      return;
    }
    if (context && !event.shiftKey) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        select(index + (event.key === 'ArrowDown' ? 1 : -1));
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        choose();
        return;
      }
    }
    if (event.key === 'Enter' && code.selectionStart === code.selectionEnd) {
      const cursor = code.selectionStart;
      const line = code.value.slice(0, cursor).split('\n').pop();
      const indent = line.match(/^\s*/)[0];
      const opens = /[({\[]\s*$/.test(line);
      if (!indent && !opens) return;
      event.preventDefault();
      const start = '\n' + indent + (opens ? '  ' : '');
      const end = opens && /^[)}\]]/.test(code.value.slice(cursor)) ? '\n' + indent : '';
      insert({ from: cursor, to: cursor, text: start + end, caret: cursor + start.length });
    }
  });
  code.addEventListener('input', event => {
    if (!inserting && !event.isComposing) update(true);
  });
  code.addEventListener('keyup', event => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) ||
        (list.hidden && ['ArrowUp', 'ArrowDown'].includes(event.key))) update(false);
  });
  code.addEventListener('click', () => update(false));
  // Keep the help text available to select and copy. Collapsing it on blur
  // could also move the Run button between pointerdown and click.
  code.addEventListener('blur', hideList);
  code.addEventListener('scroll', position);
  if (typeof ResizeObserver === 'function') new ResizeObserver(position).observe(source);
  return { reset, insert };
}
