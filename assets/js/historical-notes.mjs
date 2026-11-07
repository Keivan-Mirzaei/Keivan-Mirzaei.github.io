// Native details provide the no-script reading experience; Escape closes one level.
export function mount(root) {
  function onKeydown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const disclosure = event.target.closest('details[open]');
    if (!disclosure || !root.contains(disclosure) ||
        !disclosure.matches('.historical-note, .historical-note__sources')) return;
    event.preventDefault();
    event.stopPropagation();
    disclosure.open = false;
    disclosure.querySelector(':scope > summary')?.focus();
  }
  root.addEventListener('keydown', onKeydown);
  return () => root.removeEventListener('keydown', onKeydown);
}
