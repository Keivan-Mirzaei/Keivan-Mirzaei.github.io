import { scene } from '../widgets/src/index.mjs';

// The component lifecycle is synchronous. Supply its DOM host so the data
// and connection contracts can also be checked in the site's plain Node CI.
export function installHost(t, defaultView, width = 500) {
  class Node extends EventTarget {
    constructor() {
      super();
      this.ownerDocument = doc;
      this.nodeType = 1;
      this.children = [];
      this.attributes = new Map();
      this.writes = 0;
      this.dataset = {};
      this.style = { setProperty: (key, value) => { this.style[key] = String(value); } };
    }
    get textContent() { return this.text ?? this.children.map(node => node.textContent).join(''); }
    set textContent(text) { this.replaceChildren(); this.text = String(text); }
    append(...nodes) {
      for (let node of nodes) {
        if (typeof node === 'string') node = Object.assign(new Node(), { nodeType: 3, text: node });
        if (node.parentNode) node.remove();
        node.parentNode = this;
        this.children.push(node);
      }
    }
    remove() {
      if (!this.parentNode) return;
      const siblings = this.parentNode.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentNode = null;
    }
    prepend(...nodes) { this.replaceChildren(...nodes, ...this.children.filter(n => !nodes.includes(n))); }
    replaceWith(node) {
      if (!this.parentNode || node === this) return;
      node.remove();
      const siblings = this.parentNode.children;
      siblings[siblings.indexOf(this)] = node;
      node.parentNode = this.parentNode;
      this.parentNode = null;
    }
    replaceChildren(...nodes) {
      for (const child of this.children) child.parentNode = null;
      this.text = undefined;
      this.children = [];
      this.append(...nodes);
    }
    contains(node) {
      for (; node; node = node.parentNode) if (node === this) return true;
      return false;
    }
    setAttribute(name, value) { this.writes++; this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) { this.attributes.delete(name); }
    get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); }
    closest(selector) {
      for (let node = this; node; node = node.parentNode) {
        if (node.className && selector === '.' + node.className) return node;
      }
      return null;
    }
    focus() {}
    setPointerCapture(id) { this.pointer = id; }
    hasPointerCapture(id) { return this.pointer === id; }
    releasePointerCapture() { this.pointer = null; }
    getBoundingClientRect() { return { height: 300 }; }
    get firstChild() { return this.children[0] ?? null; }
    insertBefore(node, sibling) {
      if (!sibling) return this.append(node);
      if (node === sibling) return;
      node.remove();
      const index = this.children.indexOf(sibling);
      if (index < 0) throw new Error('Invalid insertion point');
      this.children.splice(index, 0, node);
      node.parentNode = this;
    }
    attachShadow() { this.shadowRoot = new Node(); return this.shadowRoot; }
  }
  const doc = Object.assign(new EventTarget(), {
    baseURI: 'https://example.org/talk/index.html',
    createElement: localName => Object.assign(new Node(), { localName }), defaultView,
    getElementById: () => null,
    createDocumentFragment: () => new Node(),
    createElementNS: (_, localName) => Object.assign(new Node(), { localName, clientWidth: width })
  });
  const types = new Map();
  for (const [key, value] of Object.entries({
    HTMLElement: Node, document: doc,
    customElements: { define(tag, type) { types.set(tag, type); } }
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  return types;
}

// Advance all callbacks scheduled for a frame together, without wall-clock waits.
export function frameClock() {
  let now = 0, id = 0;
  const waiting = new Map();
  return {
    ResizeObserver: class { observe() {} disconnect() {} },
    performance: { now: () => now },
    requestAnimationFrame(fn) { waiting.set(++id, fn); return id; },
    cancelAnimationFrame(key) { waiting.delete(key); },
    advance(ms) {
      now += ms;
      const frame = [...waiting.values()];
      waiting.clear();
      for (const fn of frame) fn(now);
    }
  };
}

// Run the public scene API with instantaneous playback for SVG tests.
export function diagram(t, width = 528, clock) {
  installHost(t, clock ?? { ...frameClock(), matchMedia: () => ({ matches: true }) }, width);
  let api;
  const Widget = scene('test-diagram', s => { api = s; });
  const host = new Widget();
  host.isConnected = true;
  host.connectedCallback();
  t.after(() => host.disconnectedCallback());
  return api;
}

// Both cup puzzles supply a fixed fragment of SVG and HTML. Support the
// element names and data attributes their controllers query on startup.
export function installExampleHost(t) {
  const types = installHost(t, frameClock());
  class ExampleNode extends HTMLElement {
    classList = { add() {} };
    part = { add() {} };
    matches(selector) {
      return selector.startsWith('[')
        ? this.attributes.has(selector.slice(1, -1)) : this.localName === selector;
    }
    set innerHTML(html) {
      const stack = [this];
      for (const [, close, tag, attrs, end] of html.matchAll(/<(\/?)([a-z0-9-]+)([^>]*?)(\/?)>/gi)) {
        if (close) { stack.pop(); continue; }
        const node = document.createElement(tag);
        for (const [, key, value] of attrs.matchAll(/([a-z0-9-]+)(?:="([^"]*)")?/gi)) {
          node.setAttribute(key, value ?? '');
        }
        stack.at(-1).append(node);
        if (!end) stack.push(node);
      }
    }
    querySelectorAll(selector) {
      return this.children.flatMap(child => [
        ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)
      ]);
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  }
  document.createElement = localName => Object.assign(new ExampleNode(), { localName });
  return types;
}
