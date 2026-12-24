// Separate browser entry point. This never reads or configures window.MathJax.
import { mathjax } from 'mathjax-full/ts/mathjax.ts';
import { MathML } from 'mathjax-full/ts/input/mathml.ts';
import { SVG } from 'mathjax-full/ts/output/svg.ts';
import { browserAdaptor } from 'mathjax-full/ts/adaptors/browserAdaptor.ts';
import { RegisterHTMLHandler } from 'mathjax-full/ts/handlers/html.ts';

// Reuse the scene's MathML tree. No second TeX parser, remote fonts or
// document-wide typesetting. Each SVG works in its own shadow root.
let renderer;
function draw(math) {
  if (!renderer) {
    RegisterHTMLHandler(browserAdaptor());
    renderer = mathjax.document(document, {
      InputJax: new MathML(), OutputJax: new SVG({ fontCache: 'none' })
    });
  }
  const display = math.getAttribute('display') === 'block';
  const item = new renderer.options.MathItem('', renderer.inputJax[0], display, { node: math }, { node: math });
  item.setMetrics(16, 8, 640, 1000000, 1);
  item.convert(renderer);
  const svg = item.typesetRoot.firstElementChild;
  // The TeX font uses 1000 units per em. Scale with the formula's CSS size.
  const { width, height, y } = svg.viewBox.baseVal;
  svg.setAttribute('width', width / 1000 + 'em');
  svg.setAttribute('height', height / 1000 + 'em');
  // Position the TeX baseline on the surrounding label's baseline.
  if (!display) svg.style.verticalAlign = -(height + y) / 1000 + 'em';
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

class Formula extends HTMLElement {
  // A single slider movement may update several numbers in one expression.
  #changes;

  connectedCallback() {
    const math = this.firstElementChild;
    if (math?.localName !== 'math') return;
    if (math.getAttribute('display') === 'inline') {
      // Labels are static, even when the reading next to them changes.
      if (!math.nextElementSibling) this.#render();
      return;
    }
    this.#changes ??= new MutationObserver(() => this.#render());
    this.#changes.observe(math, { childList: true, characterData: true, subtree: true });
    this.#render();
  }

  disconnectedCallback() {
    this.#changes?.disconnect();
  }

  #render() {
    const math = this.firstElementChild;
    const previous = math.nextElementSibling;
    try {
      const svg = draw(math);
      if (previous) previous.replaceWith(svg);
      else this.append(svg);
    } catch (error) {
      // Fall back to the up-to-date native expression, never a stale answer.
      previous?.remove();
      console.warn('MathWidgets is displaying native MathML.', error);
    }
  }
}

if (!customElements.get('math-widgets-formula')) customElements.define('math-widgets-formula', Formula);
