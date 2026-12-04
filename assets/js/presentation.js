import { typesetMath } from './lib/math-typesetting.mjs';
import { initializePresentationTimer } from './lib/presentation-timer.mjs';

const stage = document.querySelector('.presentation-stage');
const speakerView = document.querySelector('[data-speaker-view]');
const slides = [...stage.querySelectorAll('.slides > section')];
const speakerChannel = speakerView && 'BroadcastChannel' in window
  ? new BroadcastChannel(`presentation-notes:${location.pathname}`) : null;
const speakerMode = speakerView && new URLSearchParams(location.search).has('speaker');

function showSpeakerNotes() {
  stage.hidden = true;
  document.querySelector('[data-presentation-tools]').hidden = true;
  document.body.classList.add('presentation-speaker-page');
  const title = document.createElement('h1');
  title.textContent = stage.querySelector('h1').textContent;
  const label = document.createElement('label');
  label.textContent = 'Slide ';
  const select = document.createElement('select');
  const entries = new Map();
  let elapsed = 0;

  slides.forEach((slide, index) => {
    const entry = document.createElement('article');
    const heading = slide.querySelector('h1, h2').textContent;
    const timing = document.createElement('p');
    const timer = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const end = elapsed + Number(slide.dataset.timing || 0);
    timing.className = 'presentation-cue';
    timing.textContent = `${timer(elapsed)}–${timer(end)} · Slide ${index + 1} of ${slides.length}`;
    const name = document.createElement('h2');
    name.textContent = heading;
    entry.append(timing, name);
    const notes = slide.querySelector('aside.notes');
    if (notes) entry.append(...[...notes.childNodes].map(node => node.cloneNode(true)));
    entry.hidden = true;
    speakerView.append(entry);
    entries.set(slide.id, entry);
    select.add(new Option(heading, slide.id));
    elapsed = end;
  });
  label.append(select);
  speakerView.prepend(title, label);
  speakerView.hidden = false;
  function activate(id) {
    if (!entries.has(id)) return;
    select.value = id;
    for (const [key, entry] of entries) entry.hidden = key !== id;
  }
  select.addEventListener('change', () => activate(select.value));
  speakerChannel?.addEventListener('message', event => activate(event.data));
  activate(location.hash.replace(/^#\/?/, '').split('/')[0] || slides[0].id);
}

function populateSlideOutline(outline, chooseSlide) {
  let chapterList;
  return slides.map((slide, index) => {
    if (slide.dataset.chapter) {
      const heading = document.createElement('h3');
      heading.textContent = slide.dataset.chapter;
      outline.append(heading);
    }
    if (!chapterList || slide.dataset.chapter) {
      chapterList = document.createElement('ul');
      outline.append(chapterList);
    }
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    const number = document.createElement('span');
    number.className = 'presentation-outline-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('span');
    title.textContent = slide.querySelector('h1, h2').textContent.replace(/\s+/g, ' ').trim();
    const mark = document.createElement('span');
    mark.className = 'presentation-outline-check';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '✓';
    button.append(number, title, mark);
    button.addEventListener('click', () => chooseSlide(index));
    item.append(button);
    chapterList.append(item);
    return button;
  });
}

async function startDeck(Reveal) {
  const controls = document.querySelector('[data-presentation-controls]');
  const backButtons = controls.querySelectorAll('[data-slide-back]');
  const nextButtons = controls.querySelectorAll('[data-slide-next]');
  const position = controls.querySelector('[data-slide-position]');
  const slideIndex = controls.querySelector('[data-slide-index]');
  const slideProgress = controls.querySelector('[data-slide-progress]');
  const slideMenu = controls.querySelector('[data-slide-menu]');
  const slideOutline = controls.querySelector('[data-slide-outline]');
  const slideCount = controls.querySelector('[data-slide-count]');
  const chapterSelect = document.querySelector('[data-chapter-select]');
  const speakerLink = document.querySelector('[data-speaker-link]');
  let chapters = [];
  if (chapterSelect) {
    chapters = slides.filter(slide => slide.dataset.chapter);
    for (const chapter of chapters) chapterSelect.add(new Option(chapter.dataset.chapter, chapter.id));
    chapterSelect.hidden = !chapters.length;
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  stage.classList.add('reveal');
  document.body.classList.add('presentation-running');
  controls.hidden = false;
  const deck = new Reveal(stage);
  const outlineButtons = slideOutline ? populateSlideOutline(slideOutline, index => {
    if (deck.getCurrentSlide() !== slides[index]) deck.slide(index, 0, -1);
    closeSlideMenu();
  }) : [];
  let currentOutlineButton;
  const updateControls = () => {
    const { prev, next: more } = deck.availableFragments();
    const atStart = deck.isFirstSlide() && !prev;
    const atEnd = deck.isLastSlide() && !more;
    for (const button of backButtons) button.disabled = atStart;
    for (const button of nextButtons) button.disabled = atEnd;
    const number = deck.getSlidePastCount() + 1;
    const total = deck.getTotalSlides();
    const status = `Slide ${number} of ${total}`;
    if (slideIndex) {
      position.textContent = String(number);
      slideIndex.setAttribute('aria-label', `${status}. Open slide navigation.`);
      slideIndex.title = status;
      slideProgress.setAttribute('stroke-dasharray', `${100 * number / total} 100`);
      slideCount.textContent = `${number} / ${total}`;
      const selectedButton = outlineButtons[number - 1];
      if (currentOutlineButton !== selectedButton) {
        currentOutlineButton?.removeAttribute('aria-current');
        selectedButton?.setAttribute('aria-current', 'step');
        currentOutlineButton = selectedButton;
      }
    } else {
      position.textContent = status;
    }
    const current = deck.getCurrentSlide();
    if (speakerLink) {
      speakerLink.href = `?speaker=1#${current.id}`;
      speakerChannel?.postMessage(current.id);
    }
    if (chapterSelect) {
      const chapter = chapters.findLast(slide => slides.indexOf(slide) <= slides.indexOf(current));
      if (chapter) chapterSelect.value = chapter.id;
    }
  };
  try {
    await deck.initialize({
      embedded: true,
      disableLayout: true,
      controls: false,
      progress: false,
      overview: false,
      touch: false,
      scrollActivationWidth: null,
      hash: true,
      fragmentInURL: true,
      transition: reduceMotion ? 'none' : 'fade',
      transitionSpeed: 'fast',
      autoAnimate: false,
      keyboardCondition: event => {
        if (slideMenu?.matches(':popover-open')) return false;
        if (event.target.closest?.('input, select, textarea, [contenteditable]')) return false;
        return event.code !== 'Space' || !event.target.closest?.('button, a[href]');
      }
    });
  } catch (error) {
    deck.destroy();
    stage.classList.remove('reveal');
    document.body.classList.remove('presentation-running');
    controls.hidden = true;
    if (chapterSelect) chapterSelect.hidden = true;
    throw error;
  }

  function closeSlideMenu() {
    if (!slideMenu?.matches(':popover-open')) return;
    slideMenu.hidePopover();
    slideIndex.focus({ preventScroll: true });
  }
  for (const button of backButtons) button.addEventListener('click', () => { deck.prev(); closeSlideMenu(); });
  for (const button of nextButtons) button.addEventListener('click', () => { deck.next(); closeSlideMenu(); });
  slideMenu?.addEventListener('toggle', event => {
    if (event.newState !== 'open' || !currentOutlineButton) return;
    currentOutlineButton.focus({ preventScroll: true });
    currentOutlineButton.scrollIntoView({ block: 'nearest' });
  });
  chapterSelect?.addEventListener('change', () => {
    deck.slide(slides.findIndex(slide => slide.id === chapterSelect.value), 0, -1);
  });
  for (const event of ['slidechanged', 'fragmentshown', 'fragmenthidden']) deck.on(event, updateControls);
  updateControls();
}

if (speakerMode) {
  showSpeakerNotes();
} else {
  const timer = document.querySelector('[data-lecture-timer]');
  if (timer) initializePresentationTimer(timer);
  if (stage.hasAttribute('data-presentation-math')) typesetMath(stage).catch(error => console.warn(error));
  if (globalThis.Reveal) startDeck(globalThis.Reveal).catch(error => console.warn(error));
}
