(() => {
  'use strict';

  const width = 544;
  const height = 176;
  const left = 74;
  const top = 16;
  const samples = 360;
  const functions = new Map(
    ['sin', 'cos', 'tan', 'exp', 'log', 'sqrt', 'abs'].map(name => [name, Math[name]])
  );
  const operators = {
    '+': (a, b) => a + b,
    '-': (a, b) => a - b,
    '*': (a, b) => a * b,
    '/': (a, b) => a / b,
    '^': (a, b) => a ** b,
    '==': (a, b) => a === b,
    '!=': (a, b) => a !== b,
    '<': (a, b) => a < b,
    '<=': (a, b) => a <= b,
    '>': (a, b) => a > b,
    '>=': (a, b) => a >= b
  };
  const privateFields = new Set(['__proto__', 'prototype', 'constructor']);

  function evaluate([type, a, b, c], scope, x) {
    switch (type) {
      case 'literal':
      case 'num': return a;
      case 'var': return a === 'x' ? x : scope.get(a);
      case 'neg': return -evaluate(a, scope, x);
      case 'call': return scope.get(a)(evaluate(b, scope, x));
      case 'if': return evaluate(evaluate(a, scope, x) ? b : c, scope, x);
      case 'field': {
        const value = evaluate(a, scope, x);
        if (value === null || typeof value !== 'object' || privateFields.has(b)) return undefined;
        const field = Object.getOwnPropertyDescriptor(value, b);
        // Read data returned by the widget, without running accessors or methods.
        return field && typeof field.value !== 'function' ? field.value : undefined;
      }
      default: return operators[type](evaluate(a, scope, x), evaluate(b, scope, x));
    }
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text ?? '';
    return node;
  }

  function svg(tag, attrs, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function format(value) {
    if (typeof value === 'string' || typeof value === 'boolean') return String(value);
    if (value !== null && typeof value === 'object') return JSON.stringify(value);
    if (!Number.isFinite(value)) return 'undefined';
    return String(Number(value.toPrecision(4))).replace(/-/g, '−');
  }

  function ticks([min, max]) {
    const target = (max - min) / 4;
    const unit = 10 ** Math.floor(Math.log10(target));
    const step = [1, 2, 5, 10].find(n => n * unit >= target) * unit;
    const first = Math.ceil(min / step - 1e-10);
    // Integer multiples avoid accumulating floating-point error across the axis.
    const count = Math.min(8, Math.floor(max / step + 1e-10) - first + 1);
    return Array.from({ length: count }, (_, index) => (first + index) * step);
  }

  function makeGraph(spec) {
    const graph = svg('svg', {
      class: 'mathslides-graph', viewBox: '0 0 646 224',
      role: 'img', 'aria-label': (spec.title || 'Plot') + '. x from ' + spec.x.join(' to ') + ', y from ' + spec.y.join(' to ')
    });
    const toX = x => width * (x - spec.x[0]) / (spec.x[1] - spec.x[0]);
    const toY = y => height * (spec.y[1] - y) / (spec.y[1] - spec.y[0]);
    for (const x of ticks(spec.x)) {
      const position = left + toX(x);
      graph.append(svg('line', {
        class: x === 0 ? 'mathslides-axis' : 'mathslides-grid',
        x1: position, x2: position, y1: top, y2: top + height
      }), svg('text', { x: position, y: top + height + 19, 'text-anchor': 'middle' }, format(x)));
    }
    for (const y of ticks(spec.y)) {
      const position = top + toY(y);
      graph.append(svg('line', {
        class: y === 0 ? 'mathslides-axis' : 'mathslides-grid',
        x1: left, x2: left + width, y1: position, y2: position
      }), svg('text', { x: left - 9, y: position + 4, 'text-anchor': 'end' }, format(y)));
    }
    graph.append(
      svg('text', { x: left + width + 12, y: top + height + 19 }, 'x'),
      svg('text', { x: left + 5, y: 12 }, 'y')
    );
    const marks = svg('svg', { x: left, y: top, width, height, overflow: 'hidden' });
    graph.append(marks);
    return { graph, marks, toX, toY };
  }

  function curvePaths(fn, spec, toY, shaded) {
    const [xmin, xmax] = spec.x;
    const [ymin, ymax] = spec.y;
    const dx = (xmax - xmin) / samples;
    const pixelStep = width / samples;
    const stroke = [];
    const fill = [];
    const clip = y => Math.min(ymax, Math.max(ymin, y));
    const point = (px, y) => px.toFixed(2) + ' ' + toY(clip(y)).toFixed(2);
    let prev = fn(xmin);
    let connected = false;
    let fillEnd = null;
    const breakPaths = () => {
      connected = false;
      if (fillEnd !== null) fill.push('L' + point(fillEnd, 0) + 'Z');
      fillEnd = null;
    };
    for (let i = 1; i <= samples; i++) {
      const x = xmin + i * dx;
      const y = fn(x);
      const y0 = prev;
      prev = y;
      if (!Number.isFinite(y0) || !Number.isFinite(y)) {
        breakPaths();
        continue;
      }
      // A steep jump whose midpoint leaves the endpoint interval often spans a pole.
      if (Math.abs(y - y0) > (ymax - ymin) / 2) {
        const mid = fn(x - dx / 2);
        if (!Number.isFinite(mid) || mid < Math.min(y0, y) || mid > Math.max(y0, y)) {
          breakPaths();
          continue;
        }
      }
      const pixelX = (i - 1) * pixelStep;
      const clippedPoint = (value, fraction) => {
        const t = value === clip(value) ? fraction : (clip(value) - y0) / (y - y0);
        return point(pixelX + t * pixelStep, value);
      };
      if (shaded && fillEnd === null) fill.push('M' + point(pixelX, 0), 'L' + point(pixelX, y0));
      const visible = Math.max(y0, y) >= ymin && Math.min(y0, y) <= ymax;
      if (visible) {
        const start = clippedPoint(y0, 0);
        const end = clippedPoint(y, 1);
        if (!connected) stroke.push('M' + start);
        stroke.push('L' + end);
        // Keep the true intersections when the curve enters or leaves the frame.
        if (shaded && y0 !== clip(y0)) fill.push('L' + start);
        if (shaded && y !== clip(y)) fill.push('L' + end);
      }
      connected = visible && y === clip(y);
      if (shaded) {
        fillEnd = i * pixelStep;
        fill.push('L' + point(fillEnd, y));
      }
    }
    breakPaths();
    return { stroke: stroke.join(' '), fill: fill.join(' ') };
  }

  function makeRangeControl(control, redraw, figure) {
    const row = element('div', 'mathslides-control');
    const label = element('label', 'mathslides-label');
    const name = element('span', 'mathslides-name', control.name);
    const range = document.createElement('input');
    range.type = 'range';
    range.name = control.name;
    range.min = control.min;
    range.max = control.max;
    range.step = control.step;
    range.value = control.max;
    const end = range.valueAsNumber;
    range.value = control.value;
    const output = element('output', 'mathslides-value');
    output.setAttribute('aria-live', 'off');
    output.value = format(range.valueAsNumber);
    label.append(name, range);
    row.append(label, output);

    const read = () => range.valueAsNumber;
    const setRange = value => {
      range.value = value;
      output.value = format(read());
    };
    const update = () => {
      output.value = format(read());
      redraw();
    };
    if (control.kind !== 'play') {
      range.addEventListener('input', update);
      return { row, read, write: setRange };
    }

    const button = element('button', 'mathslides-play');
    button.type = 'button';
    row.append(button);
    let frame = null;
    const setButton = () => {
      button.textContent = frame !== null ? 'Pause' : range.valueAsNumber >= end ? 'Replay' : 'Play';
      button.setAttribute('aria-label', button.textContent + ' ' + control.name);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = null;
      setButton();
    };
    const slide = figure.closest('.reveal section');
    const hidden = () => document.hidden || figure.closest('[hidden], [aria-hidden="true"]') ||
      (slide?.closest('.reveal.ready') && !slide.classList.contains('present'));
    button.addEventListener('click', () => {
      if (frame !== null) return stop();
      if (range.valueAsNumber >= end) range.value = control.min;
      const start = range.valueAsNumber;
      const startTime = performance.now();
      const frameStep = now => {
        if (hidden()) return stop();
        const next = start + (end - control.min) * (now - startTime) / 5000;
        const old = range.value;
        range.value = Math.min(next, end);
        if (old !== range.value) update();
        if (next >= end) return stop();
        frame = requestAnimationFrame(frameStep);
      };
      update();
      frame = requestAnimationFrame(frameStep);
      setButton();
    });
    range.addEventListener('input', () => { stop(); update(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
    window.addEventListener('pagehide', stop);
    setButton();
    return { row, read, write(value) { setRange(value); stop(); } };
  }

  function makeControl(control, redraw, figure) {
    if (control.kind === 'state') {
      let value = control.value;
      return { read: () => value, write(next) { value = next; } };
    }
    if (control.kind === 'slider' || control.kind === 'play') return makeRangeControl(control, redraw, figure);
    const row = element('div', 'mathslides-control');
    if (control.kind === 'button') {
      const button = element('button', 'mathslides-action', control.label || control.name);
      button.type = 'button';
      button.name = control.name;
      let count = control.value ?? 0;
      button.addEventListener('click', () => { count++; redraw(); });
      row.append(button);
      return { row, read: () => count };
    }
    const label = element('label', 'mathslides-label');
    const field = document.createElement(control.kind === 'choice' ? 'select' : 'input');
    field.name = control.name;
    if (control.kind === 'choice') {
      for (const option of control.options) field.add(new Option(option, option));
      field.value = control.value ?? control.options[0];
    } else if (control.kind === 'toggle') {
      field.type = 'checkbox';
      field.checked = control.value;
    } else {
      field.type = control.kind;
      if (control.kind === 'number') field.step = 'any';
      field.value = control.value;
    }
    label.append(element('span', 'mathslides-name', control.name), field);
    row.append(label);
    field.addEventListener('input', redraw);
    field.addEventListener('change', redraw);
    function read() {
      if (control.kind === 'toggle') return field.checked;
      if (control.kind === 'number') return field.valueAsNumber;
      return field.value;
    }
    function write(value) {
      if (control.kind === 'toggle') field.checked = value;
      else field.value = value;
    }
    return { row, read, write };
  }

  function keepWidgetKeys(container) {
    // Let native inputs and custom elements (including their shadow trees) use
    // keyboard events before they reach the presentation's document shortcuts.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      container.addEventListener(type, event => event.stopPropagation());
    }
  }

  function sameData(a, b, seen = new WeakMap()) {
    if (Object.is(a, b)) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
        Array.isArray(a) !== Array.isArray(b)) return false;
    if (seen.has(a)) return seen.get(a) === b;
    seen.set(a, b);
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length &&
      keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key], seen));
  }

  function makeWidget(statement, container, redraw) {
    const holder = element('div', 'mathslides-widget');
    const message = element('p', 'mathslides-widget-message');
    container.append(holder);
    keepWidgetKeys(holder);
    let node;
    let previous;
    if (!customElements.get(statement.tag)) {
      message.textContent = 'Load the widget script that defines <' + statement.tag + '>.';
      holder.append(message);
      customElements.whenDefined(statement.tag).then(redraw);
    }
    return scope => {
      if (!customElements.get(statement.tag)) return;
      try {
        if (!node) {
          node = document.createElement(statement.tag);
          node.addEventListener('input', redraw);
        }
        const params = Object.fromEntries(Object.entries(statement.props ?? {}).map(
          ([key, expr]) => [key, evaluate(expr, scope)]
        ));
        if (!sameData(params, previous)) {
          // Widget values may be mutable records. Keep a snapshot so later
          // in-place edits and newly allocated but equal records are distinguished.
          previous = structuredClone(params);
          node.params = params;
        }
        if (node.parentNode !== holder) holder.append(node);
        if (statement.name) scope.set(statement.name, node.value);
        message.remove();
      } catch (error) {
        previous = undefined;
        message.textContent = 'Could not update <' + statement.tag + '>. ' + error.message;
        holder.append(message);
      }
    };
  }

  function mountEmbed(statement, container) {
    const frame = element('iframe', 'mathslides-embed');
    frame.title = statement.label;
    frame.height = statement.height;
    frame.loading = 'lazy';
    if (statement.srcdoc !== undefined) {
      frame.setAttribute('sandbox', 'allow-scripts allow-forms');
      frame.srcdoc = statement.srcdoc;
    } else {
      frame.src = statement.src;
    }
    container.append(frame);
  }

  function initialize(figure) {
    const spec = JSON.parse(figure.querySelector('script.mathslides-spec').textContent);
    const statements = Array.isArray(spec.statements) ? spec.statements : [];
    if (spec.title) figure.prepend(element('figcaption', 'mathslides-title', spec.title));
    const plot = spec.x && spec.y ? makeGraph(spec) : null;
    if (plot) figure.append(plot.graph);
    const shaded = new Set(statements.filter(s => s.kind === 'shade').map(s => s.name));
    if (shaded.size) {
      const label = plot.graph.getAttribute('aria-label');
      plot.graph.setAttribute('aria-label', label + '. Shading between zero and ' + [...shaded].join(', '));
    }
    const legend = element('div', 'mathslides-legend');
    const points = element('div', 'mathslides-readouts');
    const curveCount = statements.filter(s => s.kind === 'curve').length;
    const pointCount = statements.filter(s => s.kind === 'point').length;
    // Mount controls and outputs once. Refresh their data in declaration order.
    const controls = new Map();
    for (const control of Array.isArray(spec.controls) ? spec.controls : []) {
      const binding = makeControl(control, redraw, figure);
      controls.set(control.name, binding);
      if (binding.row) {
        keepWidgetKeys(binding.row);
        figure.append(binding.row);
      }
    }
    const updates = [];
    let curveIndex = 0;
    let pointIndex = 0;
    const dots = [];
    let currentScope;
    let drawing = false;
    let actions;
    for (const statement of statements) {
      if (statement.kind !== 'action') actions = null;
      if (statement.kind === 'curve') {
        const style = 'mathslides-series-' + (curveIndex++ % 4);
        const path = svg('path', { class: 'mathslides-curve ' + style });
        let area;
        if (shaded.has(statement.name)) {
          area = svg('path', { class: 'mathslides-shade ' + style, 'data-curve': statement.name });
          plot.marks.prepend(area);
        }
        plot.marks.append(path);
        if (curveCount > 1) legend.append(element('span', style, statement.name + '(x)'));
        updates.push(scope => {
          const fn = x => evaluate(statement.expr, scope, x);
          scope.set(statement.name, fn);
          const paths = curvePaths(fn, spec, plot.toY, Boolean(area));
          path.setAttribute('d', paths.stroke);
          if (area) area.setAttribute('d', paths.fill);
        });
      } else if (statement.kind === 'point') {
        const dot = svg('circle', { class: 'mathslides-point', r: 5.5 });
        dots.push(dot);
        const readout = element('span', 'mathslides-point-readout');
        points.append(readout);
        const name = pointCount > 1 ? 'Point ' + (++pointIndex) : 'Point';
        updates.push(scope => {
          const x = evaluate(statement.x, scope);
          const y = evaluate(statement.y, scope);
          const finite = Number.isFinite(x) && Number.isFinite(y);
          const visible = finite && x >= spec.x[0] && x <= spec.x[1] && y >= spec.y[0] && y <= spec.y[1];
          dot.setAttribute('visibility', visible ? 'visible' : 'hidden');
          if (visible) {
            dot.setAttribute('cx', plot.toX(x));
            dot.setAttribute('cy', plot.toY(y));
          }
          readout.textContent = name + ' (' + format(x) + ', ' + format(y) + ')' +
            (finite && !visible ? ' outside view' : '');
        });
      } else if (statement.kind === 'let') {
        updates.push(scope => scope.set(statement.name, evaluate(statement.expr, scope)));
      } else if (statement.kind === 'action') {
        if (!actions) {
          actions = element('div', 'mathslides-control mathslides-actions');
          keepWidgetKeys(actions);
          figure.append(actions);
        }
        const button = element('button', 'mathslides-action mathslides-command', statement.label);
        button.type = 'button';
        button.addEventListener('click', () => {
          if (!currentScope || drawing) return;
          // Evaluate every right-hand side first, so actions can swap values.
          const changes = statement.assignments.map(({ name, expr }) => [controls.get(name), evaluate(expr, currentScope)]);
          for (const [binding, value] of changes) binding.write(value);
          redraw();
        });
        actions.append(button);
      } else if (statement.kind === 'readout') {
        const label = element('label', 'mathslides-result', statement.label);
        const output = element('output', 'mathslides-readout');
        output.setAttribute('aria-label', statement.label);
        output.setAttribute('aria-live', 'off');
        label.append(output);
        figure.append(label);
        updates.push(scope => { output.value = format(evaluate(statement.expr, scope)); });
      } else if (statement.kind === 'widget') {
        updates.push(makeWidget(statement, figure, redraw));
      } else if (statement.kind === 'embed') {
        mountEmbed(statement, figure);
      }
    }
    if (plot) plot.marks.append(...dots);
    if (curveCount > 1) plot.graph.after(legend);
    if (pointCount) (curveCount > 1 ? legend : plot.graph).after(points);

    function redraw() {
      // A widget can emit input while accepting params or connecting. Its fresh
      // value is read in this same pass, before any dependent output is updated.
      if (drawing) return;
      drawing = true;
      try {
        const scope = new Map(functions);
        scope.set('pi', Math.PI);
        for (const [name, binding] of controls) scope.set(name, binding.read());
        for (const update of updates) update(scope);
        currentScope = scope;
      } finally {
        drawing = false;
      }
    }
    redraw();
    figure.setAttribute('data-mathslides-ready', '');
  }

  function start() {
    for (const figure of document.querySelectorAll('figure.mathslides-plot:not([data-mathslides-ready])')) {
      try {
        initialize(figure);
      } catch (error) {
        figure.append(element('p', 'mathslides-error', 'Could not draw this figure: ' + error.message));
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
