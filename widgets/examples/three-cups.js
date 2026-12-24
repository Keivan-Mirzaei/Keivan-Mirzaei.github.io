(() => {
  // widgets/authoring/three-cups-controller.mjs
  function initializeThreeCups(widget, onChange) {
    const cups = [...widget.querySelectorAll("[data-cup]")];
    const count = widget.querySelector("[data-cups-count]");
    const status = widget.querySelector("[data-cups-status]");
    const flip = widget.querySelector("[data-cups-flip]");
    const reset2 = widget.querySelector("[data-cups-reset]");
    const undo2 = widget.querySelector("[data-cups-undo]");
    const history = [], future = [];
    const redo2 = widget.querySelector("[data-cups-redo]");
    let facingUp = [false, false, false];
    const selected = /* @__PURE__ */ new Set();
    let moves = 0;
    function render(message) {
      cups.forEach((cup2, index) => {
        const facing = facingUp[index] ? "up" : "down";
        const isSelected = selected.has(index);
        cup2.dataset.facing = facing;
        cup2.setAttribute("aria-pressed", String(isSelected));
        cup2.setAttribute("aria-label", `Cup ${index + 1}, facing ${facing}, ${isSelected ? "selected" : "not selected"}`);
        cup2.querySelector("[data-cup-orientation]").textContent = `Facing ${facing}`;
        cup2.querySelector("[data-cup-selection]").textContent = isSelected ? "Selected" : "Select";
      });
      const up = facingUp.filter(Boolean).length;
      count.textContent = `${moves} ${moves === 1 ? "move" : "moves"} \xB7 ${up} of 3 up`;
      flip.disabled = selected.size !== 2;
      if (undo2) undo2.disabled = history.length === 0;
      if (redo2) redo2.disabled = future.length === 0;
      status.textContent = message;
      onChange?.({ moves, up, facingUp: [...facingUp], selected: [...selected].sort().map((i) => i + 1) });
    }
    function selectionMessage() {
      if (selected.size === 0) return "Select two cups to flip together.";
      const numbers = [...selected].sort().map((index) => index + 1);
      if (selected.size === 1) return `Cup ${numbers[0]} selected. Select one more cup.`;
      return `Cups ${numbers.join(" and ")} selected. Press Flip selected to turn both over.`;
    }
    cups.forEach((cup2, index) => {
      cup2.disabled = false;
      cup2.addEventListener("click", () => {
        if (selected.has(index)) selected.delete(index);
        else if (selected.size < 2) selected.add(index);
        else {
          render("Two cups are selected. Deselect a cup to choose another pair.");
          return;
        }
        render(selectionMessage());
      });
    });
    flip.addEventListener("click", () => {
      if (selected.size !== 2) return;
      future.length = 0;
      history.push({ facingUp: [...facingUp], moves });
      if (history.length > 60) history.shift();
      const pair = [...selected].sort();
      pair.forEach((index) => {
        facingUp[index] = !facingUp[index];
      });
      moves += 1;
      selected.clear();
      const upCount = facingUp.filter(Boolean).length;
      render(`Cups ${pair.map((index) => index + 1).join(" and ")} flipped. ${upCount} of 3 cups face up. Select two cups for your next move.`);
      cups[pair[0]].focus({ preventScroll: true });
    });
    reset2.disabled = false;
    reset2.addEventListener("click", () => {
      if (moves === 0) {
        selected.clear();
        render("All three cups face down. Select two cups to begin.");
        return;
      }
      future.length = 0;
      history.push({ facingUp: [...facingUp], moves });
      if (history.length > 60) history.shift();
      facingUp = [false, false, false];
      moves = 0;
      selected.clear();
      render("Reset: all three cups face down. Select two cups to begin.");
      cups[0].focus({ preventScroll: true });
    });
    undo2?.addEventListener("click", () => {
      if (!history.length) return;
      future.push({ facingUp: [...facingUp], moves });
      ({ facingUp, moves } = history.pop());
      selected.clear();
      render("Move undone. Select two cups for your next move.");
    });
    redo2?.addEventListener("click", () => {
      if (!future.length) return;
      history.push({ facingUp: [...facingUp], moves });
      ({ facingUp, moves } = future.pop());
      selected.clear();
      render("Move restored. Select two cups for your next move.");
    });
    render("Select two cups to begin.");
  }

  // widgets/authoring/three-cups.css
  var three_cups_default = ':host {\n  display: block;\n  width: 100%;\n  container-type: inline-size;\n}\n\n/* The puzzle supplies its own frame inside the widget. */\n:host [part~="widget"] { padding: 0; border: 0; background: transparent; }\n\n.three-cups-widget {\n  --cup-paper: var(--cups-paper, var(--widget-surface, var(--paper, light-dark(#fcfcf9, #191e1a))));\n  --cup-ink: var(--cups-ink, var(--widget-ink, var(--ink, light-dark(#282e29, #eef1ea))));\n  --cup-muted: var(--cups-muted, var(--muted, light-dark(#686e66, #b9c6be)));\n  --cup-line: var(--cups-border, var(--widget-border, var(--line, light-dark(#e0e4dc, #49594d))));\n  --cup-accent: var(--cups-accent, var(--widget-accent, var(--green, light-dark(#285b46, #a5d6b4))));\n  --cup-on-accent: var(--cups-on-accent, light-dark(white, #17291e));\n  --cup-tint: var(--cups-selected-surface, var(--tint, light-dark(#e5ece2, #2d4034)));\n  --cup-font: var(--widget-font, var(--sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif));\n  width: 100%;\n  max-width: var(--cups-frame-width, 660px);\n  margin: 0 auto;\n  padding: 20px;\n  border: 1px solid var(--cup-line);\n  border-radius: 10px;\n  background: var(--cup-paper);\n  color: var(--cup-ink);\n  font: 14px/1.6 var(--cup-font);\n  text-align: start;\n}\n.three-cups-widget, .three-cups-widget * { box-sizing: border-box; }\n.three-cups-widget button, .three-cups-widget summary { font: inherit; cursor: pointer; }\n.three-cups-widget :focus-visible { outline: 2px solid var(--cup-accent); outline-offset: 3px; }\n.three-cups-widget .graph-heading {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px 16px;\n}\n.three-cups-widget h3 {\n  margin: 0;\n  color: var(--cup-ink);\n  font: 500 20px/1.35 var(--cup-font);\n  letter-spacing: normal;\n}\n.three-cups-widget .activity-badge {\n  color: var(--cup-muted);\n  font-size: 12px;\n  line-height: 1.7;\n  font-variant-numeric: tabular-nums;\n  text-align: end;\n}\n.three-cups-instruction { margin: 16px 0 24px; color: var(--cup-muted); line-height: 1.75; }\n.three-cups-row {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 12px;\n  max-width: 520px;\n  margin: 0 auto 24px;\n}\n.three-cups-widget .three-cups-cup {\n  display: flex;\n  min-width: 0;\n  flex-direction: column;\n  align-items: center;\n  padding: 16px 10px 13px;\n  border: 1px solid var(--cup-line);\n  border-radius: 6px;\n  background: var(--cup-paper);\n  color: var(--cup-ink);\n  line-height: 1.45;\n  touch-action: manipulation;\n  transition: background-color .15s ease, border-color .15s ease;\n}\n@media (hover: hover) {\n  .three-cups-widget .three-cups-cup[aria-pressed="false"]:not(:disabled):hover {\n    border-color: var(--cups-hover-border, light-dark(#a6baa3, #7b947e));\n    background: var(--cups-hover-surface, light-dark(#edf1e8, #26332a));\n  }\n}\n.three-cups-widget .three-cups-cup[aria-pressed="true"] {\n  border-color: var(--cup-accent);\n  background: var(--cup-tint);\n  box-shadow: inset 0 0 0 1px var(--cup-accent);\n}\n.three-cups-number { color: var(--cup-muted); font: 10px/1.6 var(--cup-font); }\n.three-cups-illustration {\n  display: block;\n  width: min(100%, 120px);\n  height: auto;\n  margin: 4px 0 5px;\n}\n.three-cups-shadow { fill: var(--cups-shadow, light-dark(#dfe4d9, #344038)); }\n.three-cups-vessel { transform-origin: 60px 65.5px; transition: transform .35s ease; }\n.three-cups-cup[data-facing="up"] .three-cups-vessel { transform: rotate(180deg); }\n.three-cups-body, .three-cups-base, .three-cups-rim {\n  fill: var(--cups-body, light-dark(#dce6d3, #405942));\n  stroke: var(--cup-accent);\n  stroke-width: 1.8;\n  stroke-linejoin: round;\n}\n.three-cups-base { fill: var(--cups-base, light-dark(#e9efdf, #536c55)); }\n.three-cups-rim { fill: var(--cups-rim, light-dark(#f8faf1, #334b3b)); }\n.three-cups-opening { fill: var(--cups-opening, light-dark(#a6baa3, #93ad98)); }\n.three-cups-shine { fill: none; stroke: var(--cups-shine, light-dark(#f8faf1, #a9c4a8)); stroke-width: 4; stroke-linecap: round; }\n.three-cups-orientation { font-size: 12px; }\n.three-cups-selection {\n  min-width: 72px;\n  margin-top: 10px;\n  padding: 4px 8px;\n  border-radius: 20px;\n  background: var(--cups-pill, light-dark(#eef1e8, #2b382f));\n  color: var(--cup-accent);\n  font-size: 11px;\n}\n.three-cups-cup[aria-pressed="true"] .three-cups-selection {\n  background: var(--cup-accent);\n  color: var(--cup-on-accent);\n}\n.three-cups-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; }\n.three-cups-controls .secondary-button {\n  min-height: 44px;\n  padding: 9px 15px;\n  border: 0;\n  border-radius: 3px;\n  background: var(--cup-accent);\n  color: var(--cup-on-accent);\n  font: 12px/1.6 var(--cup-font);\n}\n.three-cups-controls .panel-button {\n  display: inline-flex;\n  min-width: 44px;\n  min-height: 44px;\n  justify-content: center;\n  align-items: center;\n  gap: 7px;\n  padding: 9px 12px;\n  border: 1px solid var(--cup-line);\n  border-radius: 7px;\n  background: var(--cup-paper);\n  color: var(--cup-ink);\n  font: 13px/1.4 var(--cup-font);\n  white-space: nowrap;\n}\n.three-cups-controls .panel-button svg { width: 18px; height: 18px; flex-shrink: 0; }\n.three-cups-controls .panel-button:not(:disabled):hover, .three-cups-help[open] > summary {\n  background: var(--cup-tint);\n  border-color: var(--cups-hover-border, light-dark(#b6c7b0, #7b947e));\n}\n.three-cups-controls button:disabled { opacity: .5; cursor: default; }\n.three-cups-controls .secondary-button:disabled { opacity: .45; }\n.three-cups-help { margin: 0; padding: 0; }\n.three-cups-help[open], .three-cups-help[open]::details-content { display: contents; }\n.three-cups-help summary { list-style: none; }\n.three-cups-help summary::-webkit-details-marker { display: none; }\n.three-cups-help .panel-help-content {\n  order: 99;\n  flex: 1 0 100%;\n  margin: 0;\n  padding: 16px;\n  border: 1px solid var(--cup-line);\n  border-radius: 8px;\n  color: var(--cup-muted);\n  font: 13px/1.7 var(--cup-font);\n}\n.panel-help-content p { margin: 0; }\n.three-cups-status { min-height: 3.4em; margin: 14px 0 0; color: var(--cup-accent); font: 13px/1.7 var(--cup-font); }\n@container (max-width: 480px) {\n  .three-cups-widget { padding: 14px; }\n  .three-cups-widget h3 { font-size: 18px; }\n  .three-cups-row { gap: 7px; }\n  .three-cups-widget .three-cups-cup { padding: 12px 4px 11px; }\n  .three-cups-selection { min-width: 0; font-size: 10px; }\n  .three-cups-orientation { font-size: 11px; }\n  .three-cups-controls { gap: 8px; }\n}\n@media (prefers-reduced-motion: reduce) {\n  .three-cups-vessel, .three-cups-widget .three-cups-cup { transition: none; }\n}\n';

  // widgets/authoring/three-cups.mjs
  function cup(number) {
    return `<button class="three-cups-cup" type="button" data-cup>
    <span class="three-cups-number" aria-hidden="true">Cup ${number}</span>
    <svg class="three-cups-illustration" viewBox="0 0 120 134" aria-hidden="true" focusable="false">
      <ellipse class="three-cups-shadow" cx="60" cy="118" rx="38" ry="5"/>
      <g class="three-cups-vessel">
        <path class="three-cups-body" d="M41 32 Q60 24 79 32 L95 99 Q60 113 25 99 Z"/>
        <path class="three-cups-shine" d="M46 45 L36 87"/>
        <ellipse class="three-cups-base" cx="60" cy="32" rx="19" ry="6"/>
        <ellipse class="three-cups-rim" cx="60" cy="99" rx="35" ry="9"/>
        <ellipse class="three-cups-opening" cx="60" cy="99" rx="27" ry="5"/>
      </g>
    </svg>
    <span class="three-cups-orientation" data-cup-orientation aria-hidden="true"></span>
    <span class="three-cups-selection" data-cup-selection aria-hidden="true"></span>
  </button>`;
  }
  function icon(content) {
    return `<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
  }
  var undo = icon('<path d="m8 4-5 5 5 5M3 9h10a7 7 0 0 1 7 7v4"/>');
  var redo = icon('<path d="m16 4 5 5-5 5m5-5H11a7 7 0 0 0-7 7v4"/>');
  var reset = icon('<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>');
  var info = icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>');
  MathWidgets.defineWidget("three-cups", (w) => {
    const panel = document.createElement("section");
    panel.className = "graph-widget widget-frame three-cups-widget";
    panel.setAttribute("part", "cup-panel");
    panel.setAttribute("data-three-cups", "");
    panel.setAttribute("aria-labelledby", "cups-heading");
    panel.innerHTML = `<style>${three_cups_default}</style>
    <div class="graph-heading" part="cup-heading">
      <h3 id="cups-heading">Three cups</h3>
      <span class="activity-badge" data-cups-count></span>
    </div>
    <p class="three-cups-instruction" part="cup-instructions" id="cups-instructions">Select two cups, then press Flip selected. Select a cup again to deselect it.</p>
    <div class="three-cups-row" part="cup-row" role="group" aria-label="Choose two cups" aria-describedby="cups-instructions">
      ${[1, 2, 3].map(cup).join("")}
    </div>
    <div class="three-cups-controls panel-actions" part="cup-controls">
      <button type="button" class="secondary-button" data-cups-flip>Flip selected</button>
      <button type="button" class="panel-button" data-cups-undo>${undo}<span>Undo</span></button>
      <button type="button" class="panel-button" data-cups-redo>${redo}<span>Redo</span></button>
      <button type="button" class="panel-button" data-cups-reset>${reset}<span>Reset</span></button>
      <details class="panel-help three-cups-help">
        <summary class="panel-button" aria-label="Info" title="Info">${info}<span>Info</span></summary>
        <div class="panel-help-content"><p>Select two cups, then Flip selected. Each move flips exactly two. Undo reverses the last flip; Reset turns all cups down.</p></div>
      </details>
    </div>
    <p class="three-cups-status" part="cup-status" data-cups-status role="status" aria-atomic="true"></p>`;
    const position = w.state(null);
    w.view(panel);
    initializeThreeCups(panel, (snapshot) => {
      position.value = snapshot;
    });
    w.expose(() => position.value);
  });
})();
