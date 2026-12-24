import { renderMatrix } from './algebra.mjs';
import { renderGraph } from './axes.mjs';
import { infoOf } from './identity.mjs';
import { lifetime } from './lifetime.mjs';
import { removeDrawing } from './order.mjs';
import { dash, recolor } from './parts.mjs';

const spatial = new Set(['point3d', 'vector3d', 'parametric3d', 'surface']);
const graphs = new Set(['graph', 'parametric', 'curvePoint', 'tangent', 'integral']);

// Only the scene knows about renderers. A mathematical dependency is read as
// data, never recursively attached, even for a constrained or derived point.
export function createAttachments(s, diagram, { elements, bindInput, register, targets }) {
  const records = new WeakMap();
  const owners = new WeakMap();
  let grid, limits, defaultSpace, defaultPlot;
  function bounds(xMin, xMax, yMin, yMax, options) {
    diagram().bounds(xMin, xMax, yMin, yMax, options);
    limits = [[xMin, xMax], [yMin, yMax], typeof options === 'string' ? { label: options } : options];
  }
  function axes(...args) {
    return grid = diagram().axes(...args);
  }

  // Shared coordinate systems outlive any one of their drawings.
  function target(info, { axes, space, plot }) {
    const { kind } = info;
    if ([axes, space, plot].filter(x => x !== undefined).length > 1) {
      throw new TypeError('Choose one coordinate system per drawing.');
    }
    if (space !== undefined && (targets.get(space)?.kind !== 'space' || !spatial.has(kind))) {
      throw new TypeError('Use a space from this scene for a spatial object.');
    }
    if (plot !== undefined && targets.get(plot)?.kind !== 'plot') {
      throw new TypeError('Use a plot from this scene.');
    }
    if (axes !== undefined && (!grid || axes !== grid || spatial.has(kind) || kind === 'rectangles' || kind === 'matrix')) {
      throw new TypeError('Use the current axes from this scene for a planar object.');
    }
    if (plot || kind === 'rectangles') return plot ?? (defaultPlot ??= s.plot());
    if (spatial.has(kind)) return space ?? (defaultSpace ??= s.space());
    if (graphs.has(kind)) {
      const xRange = info.computation.parametric ? [-5, 5] : info.range;
      return grid ?? s.axes(...(limits ?? [xRange, [-5, 5]]));
    }
    if (kind !== 'matrix') return diagram();
  }

  function render(model, info, system, options) {
    const renderer = targets.get(system);
    if (renderer) return renderer.draw(model, info, options);
    if (info.kind === 'matrix') return renderMatrix(s, register, model, options);
    if (graphs.has(info.kind)) {
      const data = info.kind === 'curvePoint' ? { ...info, parameter: bindInput(info.parameter) } : info;
      return renderGraph(system, data, options);
    }
    return system.render(model, info, options, bindInput);
  }

  function mount(model, options) {
    const info = infoOf(model);
    const system = target(info, options);
    const scope = lifetime();
    try {
      const mark = scope.run(() => render(model, info, system, options));
      const nodes = Object.freeze([...elements(mark)]);
      const chain = fn => (...args) => scope.run(() => { fn(...args); return view; });
      let color;
      const view = {
        element: nodes[0], elements: nodes,
        class: chain((...names) => mark.class(...names)),
        color: chain(value => { color = value; recolor(mark, value); }),
        dashed: chain((pattern = true) => dash(mark, pattern)),
        hide: chain(() => s.hide(model)),
        show: chain(() => s.show(model))
      };
      if (mark.draggable) view.draggable = chain(step => {
        mark.draggable(step);
        if (color !== undefined) recolor(mark, color);
      });
      for (const name of ['moveTo', 'moveBy', 'rotate', 'scale', 'reflect', 'transform']) {
        if (typeof mark[name] === 'function') view[name] = (...args) => scope.run(() => mark[name](...args));
      }
      const record = { scope, view: Object.freeze(view), mark };
      for (const node of nodes) owners.set(node, scope);
      records.set(model, record);
      records.set(view, record);
      return view;
    } catch (error) {
      scope.dispose();
      throw error;
    }
  }

  function detach(...models) {
    for (const model of models) {
      const record = records.get(model);
      if (!record || record.view === model) continue;
      const { view, scope } = record;
      records.delete(model);
      records.delete(view);
      for (const node of view.elements) {
        owners.delete(node);
        removeDrawing(node);
      }
      scope.dispose();
    }
  }
  function attach(...models) {
    let options = {};
    if (models.length === 2 && !infoOf(models[1])) {
      options = models.pop();
      if (options === undefined) options = {};
      if (!options || typeof options !== 'object' || Array.isArray(options) || options.element) {
        throw new TypeError('Use s.attach(object, options) or s.attach(a, b, ...).');
      }
    }
    if (!models.length || models.some(model => !infoOf(model))) {
      throw new TypeError('Use a standalone MathWidgets object with s.attach().');
    }
    const added = [];
    try {
      const views = models.map(model => {
        if (records.has(model)) {
          if (Object.keys(options).length) throw new Error('Already attached. Use s.viewOf() or detach before changing options.');
          return records.get(model).view;
        }
        const view = mount(model, options);
        added.push(model);
        return view;
      });
      return views.length === 1 ? views[0] : views;
    } catch (error) {
      detach(...added);
      throw error;
    }
  }
  function unwrap(object) {
    if (records.has(object)) return records.get(object).mark;
    if (infoOf(object)) throw new TypeError('Use s.attach(object) before changing its drawing.');
    return object;
  }
  function own(node, fn) {
    const scope = owners.get(node);
    return scope ? scope.run(fn) : fn();
  }
  return { bounds, axes, attach, detach, viewOf: model => records.get(model)?.view, unwrap, own };
}
