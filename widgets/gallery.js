const byId = id => document.getElementById(id);
const cards = [...byId('examples').querySelectorAll('a')];
const topics = [...byId('topics').querySelectorAll('button')];
const search = byId('search');
const demo = byId('demo');
const copy = byId('copy');
const source = byId('source');
const legacyIds = {
  descent: 'descent-lab', 'gradient-descent': 'descent-lab', 'three-cups': 'cups-scene',
  tangent: 'tangent-lab', 'tangent-line': 'tangent-lab', sums: 'riemann-sums'
};
const galleryTitle = document.title;
const heading = byId('gallery-title');
const hint = byId('hint');
const back = document.querySelector('.examples-back');
const title = heading.textContent;
const introduction = hint.textContent;

// Both sizes use the same custom element. Load each example script only once.
function widget(card) {
  if (!card.dataset.loaded) {
    const script = document.createElement('script');
    const listing = byId('code-' + card.id);
    script.src = listing?.dataset.exampleSrc ?? ('examples/' + card.id + '.js');
    script.onerror = () => {
      delete card.dataset.loaded;
      if (card === current) demo.textContent = 'Unable to load this example. Please reload the page.';
    };
    document.head.append(script);
    card.dataset.loaded = 'true';
  }
  return document.createElement(card.id);
}

const previews = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting) continue;
    previews.unobserve(target);
    target.append(widget(target.parentElement));
  }
}, {rootMargin: '240px'});

for (const card of cards) {
  const preview = document.createElement('span');
  preview.className = 'preview';
  preview.inert = true;
  preview.setAttribute('aria-hidden', 'true');
  card.prepend(preview);
  previews.observe(preview);
}

function filter() {
  const topic = topics.find(button => button.getAttribute('aria-pressed') === 'true').textContent;
  const term = search.value.trim().toLowerCase();
  for (const card of cards) {
    const keywords = [card.textContent, card.dataset.topic, card.id, card.dataset.hint].join(' ');
    card.hidden = (topic !== 'All' && card.dataset.topic !== topic) || !keywords.toLowerCase().includes(term);
  }
  byId('no-results').hidden = cards.some(card => !card.hidden);
}
search.addEventListener('input', filter);
for (const button of topics) {
  button.addEventListener('click', () => {
    for (const item of topics) item.setAttribute('aria-pressed', item === button);
    filter();
  });
}

async function readFile(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url);
  return (await response.text()).trimEnd();
}

async function htmlFor(card) {
  const tag = card.id;
  const base = 'examples/' + card.id;
  const css = document.querySelector(`link[href^="${base}.css"]`);
  const [js, styles] = await Promise.all([readFile(base + '.js'), css && readFile(css.href)]);
  // Match the site's widget_formulas filter, including inline labels.
  const formulas = /\b(?:s\.math|(?:mw|MathWidgets)\.matrix)\b|\$(?!\{)[^$\n]+\$/.test(js);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${card.textContent}</title>
  <script src="math-widgets.js"></script>${formulas ? `
  <script src="mathjax-svg.js"></script>` : ''}${styles ? `
  <style>
${styles}
  </style>` : ''}
</head>
<body>
  <${tag}></${tag}>
  <script>
${js}
  </script>
</body>
</html>`;
}

let current, timer;
async function navigate() {
  if (location.hash === '#main' && current) return;
  const previous = current;
  // Only an ID in the catalog can select an example file.
  const hash = location.hash.slice(1);
  current = cards.find(card => card.id === (legacyIds[hash] || hash));
  byId('gallery').hidden = !!current;
  byId('detail').hidden = !current;
  back.hidden = !current;
  heading.textContent = current?.textContent ?? title;
  hint.textContent = current?.dataset.hint ?? introduction;
  demo.replaceChildren();
  if (!current) {
    document.title = galleryTitle;
    if (previous) {
      previous.focus({preventScroll: true});
      previous.scrollIntoView({block: 'nearest'});
    }
    return;
  }

  const card = current;
  document.title = card.textContent + ' · MathWidgets';
  const figure = widget(card);
  demo.append(figure);
  // Previews hide formulas. Upgrade native MathML only when someone opens
  // a figure that uses it, including labels inside the widget's shadow root.
  const renderer = byId('formula-renderer');
  if (renderer) customElements.whenDefined(card.id).then(() => {
    if (figure.isConnected && figure.shadowRoot?.querySelector('math-widgets-formula')) {
      renderer.replaceWith(document.importNode(renderer.content, true));
    }
  });
  heading.focus({preventScroll: true});
  window.scrollTo(0, 0);
  clearTimeout(timer);
  copy.disabled = true;
  copy.textContent = 'Copy HTML';
  const downloads = byId('formula-download');
  downloads.hidden = true;
  const listing = byId('code-' + card.id);
  if (listing) {
    source.replaceChildren(listing.content.cloneNode(true));
    downloads.hidden = !source.textContent.includes('src="mathjax-svg.js"');
    copy.disabled = false;
    return;
  }
  // The standalone HTML archive runs without the site's build step.
  source.textContent = 'Loading…';
  try {
    const html = await htmlFor(card);
    if (card !== current) return;
    source.textContent = html;
    downloads.hidden = !html.includes('src="mathjax-svg.js"');
    copy.disabled = false;
  } catch {
    if (card !== current) return;
    const link = document.createElement('a');
    link.href = `examples/${card.id}.js`;
    link.textContent = 'Open JavaScript source';
    source.replaceChildren(link);
  }
}
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(source.textContent);
    copy.textContent = 'Copied';
  } catch {
    getSelection().selectAllChildren(source);
    copy.textContent = 'HTML selected';
  }
  clearTimeout(timer);
  timer = setTimeout(() => { copy.textContent = 'Copy HTML'; }, 1800);
});
addEventListener('hashchange', navigate);
navigate();
