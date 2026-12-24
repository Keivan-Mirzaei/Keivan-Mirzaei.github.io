// The author sets the number of equal parts. The audience chooses how many to shade.
class FractionStrip extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display: block; margin: .6em 0; }
        .strip { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr;
          gap: 1px; border: 1px solid currentColor; background: currentColor; cursor: pointer; }
        .strip span { min-height: 44px; background: var(--r-background-color, white); }
        .strip [data-shaded] { background: var(--r-link-color, #27539b); }
        label { display: flex; align-items: center; gap: .6em; flex-wrap: wrap; margin-top: .4em; }
        input { flex: 1; min-width: 5em; min-height: 44px; accent-color: var(--r-link-color, #27539b); }
        input:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
      </style>
      <div class="strip" aria-hidden="true"></div>
      <label>Shaded parts <input type="range" min="0" step="1" value="0"
        aria-description="Tap a strip segment or use the arrow keys to change the number shaded.">
        <span class="count" aria-hidden="true"></span></label>`;
    this.strip = root.querySelector(".strip");
    this.slider = root.querySelector("input");
    this.count = root.querySelector(".count");
    this.params = { parts: 4 };
    this.slider.addEventListener("keydown", event => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) {
        event.stopPropagation();
      }
    });
    this.slider.addEventListener("input", event => {
      event.stopPropagation();
      this.paint();
      this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    });
    this.strip.addEventListener("click", event => {
      const piece = Array.from(this.strip.children).indexOf(event.target) + 1;
      if (!piece) return;
      this.slider.focus({ preventScroll: true });
      if (piece === this.slider.valueAsNumber) return;
      this.slider.valueAsNumber = piece;
      this.slider.dispatchEvent(new Event("input"));
    });
  }

  set params({ parts = 4 }) {
    const size = Math.min(12, Math.max(1, Math.round(Number.isFinite(parts) ? parts : 4)));
    if (size === this.parts) return;
    this.parts = size;
    this.slider.max = String(size);
    this.strip.replaceChildren(...Array.from({ length: size }, () => document.createElement("span")));
    this.paint();
  }

  get value() {
    return { numerator: this.slider.valueAsNumber, denominator: this.parts };
  }

  paint() {
    const { numerator, denominator } = this.value;
    Array.from(this.strip.children).forEach((cell, i) => cell.toggleAttribute("data-shaded", i < numerator));
    const description = `${numerator} of ${denominator}`;
    this.count.textContent = description;
    this.slider.setAttribute("aria-valuetext", description);
  }
}

customElements.define("fraction-strip", FractionStrip);
