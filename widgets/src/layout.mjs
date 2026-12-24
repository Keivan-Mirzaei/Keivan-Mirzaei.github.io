// Place whole sections once setup has added every view, step and history
// control. A section included in a custom row/column belongs to that group.
const places = ['top', 'bottom', 'left', 'right'];
const sections = new Set(['controls', 'results', 'formula']);

export function createLayout(frame, views, controls, results) {
  const positions = { controls: 'bottom', results: 'bottom' };
  let ready = false;
  let main = views;
  const sides = new Set();

  function layout(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError("Use s.layout({ controls: 'right' }).");
    }
    for (const [region, position] of Object.entries(options)) {
      if (!sections.has(region)) throw new TypeError('Use controls, results or formula in layout().');
      const allowed = region === 'formula' ? ['top', 'bottom'] : places;
      if (!allowed.includes(position)) {
        throw new RangeError('Place ' + region + ' at ' + allowed.join(', ') + '.');
      }
    }
    Object.assign(positions, options);
    if (ready) arrange();
  }

  function addView(element) {
    // Nesting s.views makes the new group the main view, not a child
    // of itself. Leave any other free controls and readouts in place.
    if (element.contains?.(views)) {
      main = element;
      if (ready) arrange();
    } else views.append(element);
  }

  function arrange() {
    const regions = { top: [], bottom: [], left: [], right: [] };
    for (const [name, element] of Object.entries({ controls, results })) {
      if (element.parentNode === frame || sides.has(element.parentNode)) {
        regions[positions[name]].push(element);
      }
    }
    if (positions.formula) views.dataset.formula = positions.formula;
    sides.clear();
    let center = main;
    if (regions.left.length || regions.right.length) {
      center = frame.ownerDocument.createElement('div');
      center.setAttribute('part', 'layout-body');
      center.dataset.sides = regions.left.length && regions.right.length ? 'both' : 'one';
      function side(items) {
        const element = frame.ownerDocument.createElement('div');
        element.setAttribute('part', 'sidebar');
        element.append(...items);
        sides.add(element);
        center.append(element);
      }
      if (regions.left.length) side(regions.left);
      center.append(main);
      if (regions.right.length) side(regions.right);
    }
    // Keep readings beside the figure, with their controls on the outside.
    frame.replaceChildren(...regions.top, center, ...regions.bottom.reverse());
  }
  return {
    layout, addView,
    ready() {
      if (main !== views || positions.formula || positions.controls !== 'bottom' || positions.results !== 'bottom') {
        arrange();
      }
      ready = true;
    }
  };
}
