// Metadata describes mathematical inputs only. Each scene owns its own views.
const objects = new WeakMap();

export function define(model, kind, data = {}) {
  objects.set(model, { kind, ...data });
  return model;
}

export const infoOf = model => objects.get(model);
