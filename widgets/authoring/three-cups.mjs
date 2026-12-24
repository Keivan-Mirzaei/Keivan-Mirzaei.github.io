// Bundle this entry to use the original site's controller on any page.
import { initializeThreeCups } from './three-cups-controller.mjs';
import css from './three-cups.css';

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
const undo = icon('<path d="m8 4-5 5 5 5M3 9h10a7 7 0 0 1 7 7v4"/>');
const redo = icon('<path d="m16 4 5 5-5 5m5-5H11a7 7 0 0 0-7 7v4"/>');
const reset = icon('<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>');
const info = icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>');

MathWidgets.defineWidget('three-cups', w => {
  const panel = document.createElement('section');
  panel.className = 'graph-widget widget-frame three-cups-widget';
  panel.setAttribute('part', 'cup-panel');
  panel.setAttribute('data-three-cups', '');
  panel.setAttribute('aria-labelledby', 'cups-heading');
  panel.innerHTML = `<style>${css}</style>
    <div class="graph-heading" part="cup-heading">
      <h3 id="cups-heading">Three cups</h3>
      <span class="activity-badge" data-cups-count></span>
    </div>
    <p class="three-cups-instruction" part="cup-instructions" id="cups-instructions">Select two cups, then press Flip selected. Select a cup again to deselect it.</p>
    <div class="three-cups-row" part="cup-row" role="group" aria-label="Choose two cups" aria-describedby="cups-instructions">
      ${[1, 2, 3].map(cup).join('')}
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
  initializeThreeCups(panel, snapshot => { position.value = snapshot; });
  w.expose(() => position.value);
});
