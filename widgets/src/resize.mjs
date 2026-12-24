// A new SVG viewBox can change the element's height. Schedule the projection
// outside the observer callback so the browser can finish the current layout.
export function observeWidth(element, resize) {
  const win = element.ownerDocument.defaultView;
  let frame;
  let width = element.clientWidth;
  resize(width);
  const observer = new win.ResizeObserver(([entry]) => {
    const next = Math.round(entry.contentRect.width);
    if (next === width) return;
    width = next;
    win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(() => resize(width));
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
    win.cancelAnimationFrame(frame);
  };
}
