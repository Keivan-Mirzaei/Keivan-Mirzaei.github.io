import { formatTime, pauseTimer, reconcile, remaining, resumeTimer } from '../gadgets/model.mjs';

export function initializePresentationTimer(element) {
  const toggle = element.querySelector('[data-timer-toggle]');
  const reset = element.querySelector('[data-timer-reset]');
  const playIcon = element.querySelector('[data-timer-play]');
  const pauseIcon = element.querySelector('[data-timer-pause]');
  const readout = element.querySelector('[data-timer-readout]');
  const duration = Number(element.dataset.lectureTimer) * 60000;
  const key = `almost-obvious:lecture-timer:${location.pathname}:${duration}`;
  const initial = { status: 'paused', deadline: null, remaining: duration };
  let timer = initial;
  let tick;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && ['running', 'paused', 'complete'].includes(saved.status)
      && Number.isFinite(saved.remaining) && saved.remaining >= 0 && saved.remaining <= duration
      && (saved.status !== 'running' || Number.isFinite(saved.deadline) && saved.deadline <= Date.now() + duration)) {
      timer = saved;
    }
  } catch {
    // The timer still works when storage is unavailable.
  }

  function save() {
    try { sessionStorage.setItem(key, JSON.stringify(timer)); } catch {}
  }

  function render() {
    clearTimeout(tick);
    const now = Date.now();
    const current = reconcile(timer, now);
    if (current !== timer) {
      timer = current;
      save();
    }
    const left = remaining(timer, now);
    const running = timer.status === 'running';
    const complete = timer.status === 'complete';
    const fresh = !running && left === duration;
    const label = running ? 'Pause lecture timer'
      : complete ? 'Restart lecture timer'
      : fresh ? 'Start lecture timer' : 'Resume lecture timer';
    element.dataset.timerState = timer.status;
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    playIcon.hidden = running;
    pauseIcon.hidden = !running;
    reset.hidden = fresh;
    readout.textContent = formatTime(left);
    if (running) tick = setTimeout(render, Math.max(20, left % 1000 || 1000));
  }

  toggle.addEventListener('click', () => {
    const now = Date.now();
    timer = reconcile(timer, now);
    timer = timer.status === 'running' ? pauseTimer(timer, now)
      : resumeTimer(timer.status === 'complete' ? initial : timer, now);
    save();
    render();
  });
  reset.addEventListener('click', () => {
    timer = initial;
    save();
    render();
    toggle.focus({ preventScroll: true });
  });
  window.addEventListener('pageshow', render);
  element.hidden = false;
  render();
}
