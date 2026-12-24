// A visual mark can own several SVG nodes (e.g. a point and its label).
// Use regular scene values for visibility so the same clock, reduced-motion
// handling and undo stack apply to drawing, fading and moving.
export function createEffects(s, elements, own = (_, fn) => fn()) {
  const states = new WeakMap();

  function nodes(object) {
    const result = elements(object);
    if (!result?.length) throw new TypeError('Expected geometry or a formula from this scene.');
    return result;
  }

  function state(node) {
    if (states.has(node)) return states.get(node);
    return own(node, () => createState(node));
  }

  function createState(node) {
    const amount = s.state(1);
    const display = node.style.display;
    const opacity = node.style.opacity;
    const baseOpacity = Number(opacity || node.getAttribute('opacity') || 1);
    let stroke;
    let restore;
    let lastFraction, lastStroke;
    s.watch(() => {
      const fraction = amount.value;
      if (lastFraction === fraction && lastStroke === stroke) return;
      lastFraction = fraction;
      lastStroke = stroke;
      // display:none also removes invisible drag handles from keyboard focus.
      node.style.display = fraction === 0 ? 'none' : display;
      const partial = fraction > 0 && fraction < 1;
      node.style.opacity = partial && !stroke ? String(baseOpacity * fraction) : opacity;
      if (partial && stroke) {
        if (!restore) {
          // A normalized path length works even as a vertex moves or the view resizes.
          const saved = ['pathLength', 'stroke-dasharray', 'stroke-dashoffset', 'fill-opacity']
            .map(key => [key, stroke.getAttribute(key)]);
          const path = stroke;
          restore = () => {
            for (const [key, value] of saved) {
              if (value === null) path.removeAttribute(key);
              else path.setAttribute(key, value);
            }
          };
          stroke.setAttribute('pathLength', '1');
          stroke.setAttribute('stroke-dasharray', '1 1');
        }
        stroke.setAttribute('stroke-dashoffset', 1 - fraction);
        stroke.setAttribute('fill-opacity', Math.max(0, fraction * 4 - 3));
      } else if (restore) {
        restore();
        restore = undefined;
      }
    });
    const effect = {
      amount,
      move(target, timing, path) {
        const plan = amount.to(target, timing);
        plan.visibility = target;
        plan.prepare = () => {
          stroke = path;
          // Drawing and fading in can also replay an already visible mark.
          if (target === 1 && (path || amount.value === 1)) return 0;
        };
        return plan;
      }
    };
    states.set(node, effect);
    return effect;
  }

  function set(objects, value) {
    const marks = objects.flatMap(nodes);
    s.act(() => {
      for (const node of marks) state(node).amount.value = value;
    });
  }
  return {
    hide(...objects) { set(objects, 0); },
    show(...objects) { set(objects, 1); },
    fadeIn(object, timing) { return nodes(object).map(node => state(node).move(1, timing)); },
    fadeOut(object, timing) { return nodes(object).map(node => state(node).move(0, timing)); },
    draw(object, timing) {
      const marks = nodes(object);
      const node = marks[0];
      const path = node.getAttribute('part') === 'segment' ? node.querySelector('line') : node;
      if (marks.length !== 1 || !['circle', 'line', 'path', 'polygon'].includes(path?.localName)) {
        throw new TypeError('Draw a path, circle, semicircle, segment or polygon. Use fadeIn for other marks.');
      }
      return state(node).move(1, timing, path);
    }
  };
}
