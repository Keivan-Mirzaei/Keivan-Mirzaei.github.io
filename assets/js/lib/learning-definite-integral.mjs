const point = (t, velocity) => [80 + 96 * t, 145 - 55 * velocity];
const coordinates = (t, velocity) => point(t, velocity).map(value => Number(value.toFixed(3))).join(' ');

function region(a, b) {
  if (a === b) return '';
  return `M${coordinates(a, 0)} L${coordinates(a, 2-a)} L${coordinates(b, 2-b)} L${coordinates(b, 0)} Z`;
}

export function definiteJourney(value = 1) {
  const input = Number(value);
  const k = Math.round(Math.max(0, Math.min(5, Number.isFinite(input) ? input : 1)) * 10);
  const time = k / 10;
  // Signed triangle and trapezoid areas, calculated in integer tenths of a second.
  const positive = (k <= 20 ? 40*k-k*k : 400) / 200;
  const negative = k > 20 ? -(k-20)*(k-20)/200 : 0;
  return {
    time,
    positive,
    negative,
    displacement: (40*k-k*k)/200,
    distance: (k <= 20 ? 40*k-k*k : 400+(k-20)*(k-20))/200,
    positivePath: region(0, Math.min(time, 2)),
    negativePath: time > 2 ? region(2, time) : '',
    boundaryX: point(time, 0)[0],
  };
}

export function initializeDefiniteIntegral(root, MathJax) {
  if (!root || root.dataset.ready || !MathJax?.tex2chtml) return;
  const document = root.ownerDocument, browser = document.defaultView;
  const controller = new AbortController(), signal = controller.signal;
  const slider = root.querySelector('[data-definite-time]');
  const positive = root.querySelector('[data-definite-positive]');
  const negative = root.querySelector('[data-definite-negative]');
  const boundary = root.querySelector('[data-definite-boundary]');
  const description = root.querySelector('#definite-plot-desc');
  const outputs = [...root.querySelectorAll('[data-definite-output]')];
  const cache = new Map();
  let state = definiteJourney(slider.value), frame = 0;

  function render() {
    frame = 0;
    positive.setAttribute('d', state.positivePath);
    negative.setAttribute('d', state.negativePath);
    boundary.setAttribute('transform', `translate(${state.boundaryX} 0)`);
    for (const output of outputs) {
      const key = output.dataset.definiteOutput;
      const value = String(state[key]);
      const tex = key === 'time' ? `T=${value}\\,\\mathrm s` : `${value}\\,\\mathrm m`;
      if (output.dataset.tex === tex) continue;
      if (!cache.has(tex)) cache.set(tex, MathJax.tex2chtml(tex, { display: false }));
      output.replaceChildren(cache.get(tex).cloneNode(true));
      output.dataset.tex = tex;
      output.dataset.value = value;
    }
    const timeUnit = state.time === 1 ? 'second' : 'seconds';
    description.textContent = `A cart has velocity 2 minus t metres per second, from zero to five seconds. Shading runs to T equals ${state.time} ${timeUnit}. Rightward motion contributes ${state.positive} metres and leftward motion contributes ${state.negative} metres. Displacement is ${state.displacement} metres; distance travelled is ${state.distance} metres.`;
    slider.setAttribute('aria-valuetext', `${state.time} ${timeUnit}; displacement ${state.displacement} metres, distance travelled ${state.distance} metres`);
    const sheet = MathJax.chtmlStylesheet?.(), current = document.getElementById('MJX-CHTML-styles');
    if (sheet && current?.textContent !== sheet.textContent) {
      if (current) current.replaceWith(sheet); else document.head.appendChild(sheet);
    }
  }

  slider.addEventListener('input', () => {
    state = definiteJourney(slider.value);
    if (!frame) frame = browser.requestAnimationFrame(render);
  }, { signal });
  const dispose = () => {
    if (frame) browser.cancelAnimationFrame(frame);
    controller.abort();
  };
  document.addEventListener('site:page', () => { if (!root.isConnected) dispose(); }, { signal });
  browser.addEventListener('pagehide', event => { if (!event.persisted) dispose(); }, { signal });
  render();
  root.querySelectorAll('[data-definite-control]').forEach(element => { element.hidden = false; });
  root.dataset.ready = 'true';
  return dispose;
}
