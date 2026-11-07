# Historical notes

Historical notes throughout the website use the **Pale vellum** treatment: a pale cream surface with softly uneven tone, very fine texture, warm ink, serif reading text, and restrained rules. The shared component is `_includes/historical-note.html`; `assets/css/historical-notes.css` is loaded by the default site layout, including lessons and articles. Keep this appearance consistent rather than creating a different paper style for each note.

## Writing and placement

Place an optional note immediately before the concept or theorem it prepares the reader to meet. Following the approach of George F. Simmons’ historical notes, write a continuous, engaging biographical account that connects a person's circumstances and mathematical questions to the coming result. The narrative should explain how an idea developed, not merely list names and dates. Use original prose, distinguish modern interpretations from historical formulations, and avoid implying that one person worked without predecessors.

The Newton–Leibniz note before the first fundamental theorem of calculus is the reference implementation: `_includes/learning/historical-notes/newton-leibniz.html`.

## Notes in the calculus course

| Lesson | Note | Placement |
| --- | --- | --- |
| 1.6 Intermediate value theorem | Bolzano | Before the intermediate value theorem |
| 3.3 Exponential, logarithmic and hyperbolic functions | Jacob Bernoulli | Before the natural exponential function |
| 4.3 Extreme values and critical numbers | Fermat | Before Fermat’s theorem on interior extrema |
| 5.3 Area as a limit | Archimedes | Before the area-limit theorem |
| 5.5 Fundamental theorem, part one | Newton and Leibniz | Before the differentiation-of-accumulation theorem |
| 7.3 Improper integrals over unbounded intervals | Torricelli | Before the improper-integral definition |
| 8.5 Operations on power series | Nicolaus Mercator | Before the term-by-term integration theorem |

Each narrative has its own include in `_includes/learning/historical-notes/`. Lessons 5.5, 7.3, and 8.5 currently contain an opening and the relevant statement; their remaining teaching material is still to be authored. The other four notes are inserted into existing lessons.

## Artwork and sources

- Use existing naturalistic oil paintings in the classical portrait tradition, matching the Newton and Leibniz paintings. Preserve original colors, aspect ratios, and clear image detail. Do not generate imaginary portraits or apply artificial aging to paintings.
- Favor reproductions with warm, restrained colors and a visible painted texture. Avoid harshly sharpened or cold, high-contrast reproductions; achieve consistency by selecting a suitable source image, without applying color filters. The Bernoulli note uses the softer 2011 Commons reproduction as a reference for this choice.
- Use legally reusable reproductions, retain a stable source record, and record the artist, painting date, medium, collection, and reproduction source. Choose a suitable existing painting or omit the image rather than mixing unrelated illustration styles.
- Captions beneath portraits contain only the sitter’s name and lifetimes. Put every artwork credit and source link inside the collapsed **Sources and artwork** section at the end of the note, together with the historical references.
- Distinguish the date of a painting from the date of the events described. A later portrait is an illustration of the person, not evidence of their appearance at the time of discovery.
- Save appropriately sized images under `assets/images/historical-notes/`, with descriptive filenames and meaningful alt text. Use `relative_url`, explicit dimensions, and lazy loading.

## Mathematical figures

Add a figure when it makes the historical mathematical argument easier to follow. A geometric construction, changing area, or surprising solid is a good reason; do not add a decorative plot to every note. Current figures illustrate Fermat’s divided segment and rectangle, Archimedes’ inscribed triangles, Torricelli’s horn, Newton and Leibniz’s accumulating area, and Mercator’s hyperbola.

Use a consistent engraved-book appearance: warm brown ink, fine precise curves, a quieter weight for construction lines, sparse diagonal hatching, and a transparent background that lets the shared vellum show through. Avoid artificial stains, distressed edges, irregular geometry, and color filters. These are modern explanatory drawings, not historical facsimiles; identify that distinction in the collapsed sources, alongside the reference for the construction.

Use `.historical-note__diagram` on the figure and save self-contained vector assets in `assets/figures/historical-notes/`. Include an accessible title and geometric description in each SVG, meaningful image alt text, explicit dimensions, and lazy loading. Render mathematical labels as MathJax vector paths, matching the lesson’s notation. Keep labels at least about 12 pixels when the drawing is displayed on a narrow phone; simplify the construction or stack diagrams when needed.

Place the figure after the paragraph introducing its construction, clear of the portrait. Its caption should explain the mathematical relationship shown. The name-and-lifetime-only caption rule applies to portraits, not mathematical figures. Keep drawing credits inside **Sources and artwork**.

## Reusing the component

The include accepts `title`, rendered HTML `content`, optional rendered HTML `sources`, and an optional unique `id`. It leaves the supplied HTML intact. Capture HTML directly, or render captured Markdown with `markdownify` before passing it in.

```liquid
{% capture history_content %}
<figure class="historical-note__portrait">
  <img src="{{ '/assets/images/historical-notes/portrait.jpg' | relative_url }}"
       width="560" height="680" loading="lazy" decoding="async"
       alt="A description of the historical portrait.">
  <figcaption>
    <span class="historical-note__sitter">Sitter’s name</span>
    <span class="historical-note__life-dates">Birth–death</span>
  </figcaption>
</figure>
<p>The historical narrative leads toward the next mathematical idea.</p>
<p class="historical-note__clear">A paragraph that resumes below the portrait.</p>
{% endcapture %}
{% capture history_sources %}
<ol><li>Historical reference with a link to its source.</li></ol>
<p>Painting credit and a link to the image record.</p>
{% endcapture %}
{% include historical-note.html
   id="unique-history-anchor"
   title="A specific title for the historical note"
   content=history_content
   sources=history_sources %}
```

Add `historical-note__portrait--left` for a left-floating portrait. Portraits stack above the prose on narrow screens. Avoid more than one small portrait beside a passage of text.

The note and its sources start closed and use native keyboard-accessible disclosures. Escape closes only the focused open disclosure and returns focus to its summary. Opening sources does not close the note. The component works without JavaScript; only the Escape shortcut is an enhancement. Its visibility is not saved between visits.
