# MathSlides

MathSlides is a Quarto format for interactive talks. Write slides in Markdown and equations in LaTeX. A `mathplot` block connects controls, calculations, graphs, and widgets on a slide. Each block keeps its own state, so two slides can use the same parameter name and keep different settings.

## Start a talk

Install [Quarto](https://quarto.org/docs/get-started/). Unzip the kit and run `quarto preview gaussian-kl.qmd` from that folder. Edit the slider ranges, the curves, or the button rule and save the file to see the change. The kit also includes gradient descent (`one-step.qmd`), animated waves (`waves.qmd`), and fraction activities (`widgets.qmd`). Keep `_extensions/mathslides/` beside your talk. With the supplied format, `quarto render your-talk.qmd` embeds the framework and the scripts listed in your talk header in a single HTML file.

~~~~markdown
---
title: A moving line
format: mathslides-revealjs
---

## What changes when the slope doubles?

Keep the intercept at one and vary the slope $m$.

```mathplot
x: -2 .. 2
y: -4 .. 5
m = slider(-2, 2, 1, 0.1)
L(x) = m*x + 1
point(0, L(0))
```
~~~~

## Write your own widget in mathplot

The first line of a definition gives the widget a name and optional parameters. The rest of that fenced block describes its controls, behavior and output. For example, this widget remembers how many steps the presenter has taken.

~~~~markdown
```mathplot
define StepCounter(limit=5)
step = state(0)
on button("Next step") set step = if(step < limit, step + 1, step)
on button("Start over") set step = 0
readout("Step", step)
```
~~~~

Put the definition once before its first use. Place the widget on a slide with a second fence.

~~~~markdown
```mathplot
use StepCounter(limit=8)
```
~~~~

`use StepCounter()` uses the default limit of five. Each `use` block creates an independent widget, so revisiting the first slide restores its own step. To share a widget across talks, save the definition fence in a file such as `step-counter.qmd` and include it once with `{{< include step-counter.qmd >}}` before the first use.

| What the author wants | What to write |
| --- | --- |
| Give each instance a starting setting | Declare a named default in `define`. Override it by name in `use`. Values can be numbers, quoted strings, or booleans. |
| Remember a value between clicks | Declare it with `state(initial)`. Show it with a `readout` or use it in a formula. |
| Give a button its own behavior | Write `on button("Label") set name = expression`. The target can be a state variable or an editable control. |
| Update several values together | Separate assignments with commas. Each expression reads the values from before the click, so `set a = b, b = a` swaps two values. |
| Draw and fill a density | Write a named curve such as `P(x) = exp(-x^2/2)/sqrt(2*pi)`, then `shade(P)` to fill between that curve and zero. |

The optimization lecture example, `gaussian-kl.qmd`, defines `GaussianKL` with two sliders, two densities and a divergence readout. Its “Match reference” button sets both sliders together. Try `use GaussianKL(startMean=0, startSpread=0.5)` to start with a narrower distribution.

## Figure notation

| Write | Result |
| --- | --- |
| `title: A moving line` | An optional caption |
| `x: -2 .. 2`, `y: -4 .. 5` on separate lines | Fixed horizontal and vertical bounds |
| `m = slider(-2, 2, 1, 0.1)` | A parameter with a minimum, maximum, initial value, and increment |
| `t = play(0, 8, 0, 1)` | A parameter the presenter can scrub or play, here in integer steps |
| `L(x) = m*x + 1` | A named curve; each function definition draws another curve |
| `p = 2*m` | A calculated value that updates when its inputs change |
| `point(p, L(p))` | A marker and its coordinates |

Use one declaration per line. Define a name before using it. Axis bounds and the settings for `slider` and `play` accept numbers or numeric definition parameters. A slider requires an initial value. A playback control starts at its minimum if the initial value is omitted. The default increment is one hundredth of the range.

To reuse a whole figure in several talks, move its fenced block into `landscape.qmd` and put `{{< include landscape.qmd >}}` where you want it on a slide. Each occurrence gets its own controls.

Formulas accept numbers, names, parentheses, `+`, `-`, `*`, `/`, and `^`. Powers associate to the right and take precedence over a leading minus. Use explicit multiplication, as in `2*x`. The constant `pi` and the functions `sin`, `cos`, `tan`, `exp`, `log`, `sqrt`, and `abs` are built in. Trigonometric functions use radians and `log` is the natural logarithm.

## Build an activity with controls

Write the controls first, then use their values in other lines of the same block. Include axis bounds when you draw a curve or mark a point. An activity made up of controls and results can stand alone.

```mathplot
unit = choice("Quarters", "Sixths")
pieces = button("Add one piece")
denominator = if(unit == "Quarters", 4, 6)
readout("Wholes", pieces / denominator)
```

| Write | Value available to the slide |
| --- | --- |
| `n = number(4)` | The number entered in an editable field |
| `answer = text("")` | The text entered by the participant |
| `show = toggle(false)` | Whether the checkbox is checked |
| `unit = choice("Quarters", "Sixths")` | The selected string, initially the first option |
| `pieces = button("Add one piece")` | The number of presses, starting at zero |
| `readout("Wholes", pieces / 4)` | A labelled result that updates when an input changes |

Use `==`, `!=`, `<`, `<=`, `>`, or `>=` to compare values. `if(condition, a, b)` evaluates the selected branch. Strings take single or double quotes. Use these expressions in readouts, curves, point coordinates, or widget parameters.

## Reuse a JavaScript Web Component

A Web Component can own a diagram, canvas simulation, editor, or other browser interface. In the talk header, list the component scripts relative to the talk file. The fraction example ships with its script.

```yaml
mathslides:
  widgets: [widgets/fraction-strip.js]
```

```mathplot
n = number(4)
part = widget("fraction-strip", parts=n)
readout("Share", part.numerator / part.denominator)
```

The `parts` parameter controls how many pieces the strip draws. Shading pieces changes the value returned by `part`, so the share updates immediately. Use `widget("element-name", ...)` on its own when a component only needs to display or handle its own interaction.

## Use MathWidgets in a talk

The starter talks and fraction strip work on their own. To run `js-widgets.qmd`, download [math-widgets.js](https://keivan-mirzaei.com/widgets/math-widgets.js) and place it beside `js-widgets.qmd`. The kit supplies the example scripts and styles in `examples/`. Run `quarto preview js-widgets.qmd` from the extracted folder.

[MathWidgets on GitHub](https://github.com/Keivan-Mirzaei/Keivan-Mirzaei.github.io/tree/main/widgets) · [Browse live examples and copy their code](https://keivan-mirzaei.com/widgets/) · [Learn MathWidgets](https://keivan-mirzaei.com/learning/mathwidgets/) · [API reference](https://keivan-mirzaei.com/widgets/reference.html)

### Add a figure to a slide

Save this talk as `my-wave.qmd` beside `js-widgets.qmd`. The header loads the library before the example script. The tag in `widget()` matches the name passed to `MathWidgets.scene()` in that script.

~~~~markdown
---
title: "A moving peak"
format: mathslides-revealjs
css: examples/layout-lab.css
mathslides:
  widgets: [math-widgets.js, examples/layout-lab.js]
---

## What changes the period?

```mathplot
widget("layout-lab")
```
~~~~

Run `quarto preview my-wave.qmd` to try the figure or `quarto render my-wave.qmd` to make a shareable HTML talk. For your own figure, put its script in `examples/` and update the filename and tag. Omit `css` if the figure uses only the default theme.

### Read a result on the slide

The first slide uses [`examples/gradient-descent.js`](https://keivan-mirzaei.com/widgets/examples/gradient-descent.js). The widget reads its starting position from `s.params.start` and publishes the current position with `s.expose(p)`. Load the two scripts in the talk header.

```yaml
mathslides:
  widgets: [math-widgets.js, examples/gradient-descent.js]
```

Use the returned number in a readout. It updates each time the audience takes a step.

```mathplot
p = widget("gradient-descent", start=-1)
readout("Distance from zero", abs(p))
```

### Reveal a scene in steps

In [Tangent lines](https://keivan-mirzaei.com/widgets/index.html#tangent-lab), **Start** draws the sine curve and **Next** reveals the tangent. The point stays draggable between stages. The final stage moves it to a maximum. To add a fourth stage, insert this line before the closing `});` in `examples/tangent-lab.js`.

```javascript
s.step('Find the minimum', () => s.viewOf(P).moveTo(-Math.PI / 2));
```

Each `s.step()` takes a label and a function that returns a move. Return an array to animate several moves together. Use **Back** to compare the two extrema.

### Place controls and style a scene

By default, the controls and readouts appear below the figure. In the [Arrange the controls](https://keivan-mirzaei.com/learning/mathwidgets/layout-and-style/arrange-the-controls/) lesson, the wave’s sliders sit to the right. This line in `examples/layout-lab.js` sets their position.

```javascript
s.layout({ controls: 'right', formula: 'top', results: 'bottom' });
```

Use `'top'`, `'bottom'`, `'left'` or `'right'` for controls and results, and `'top'` or `'bottom'` for formulas. Sidebars stack with the figure in a narrow slide column. For finer placement, see [rows and columns](https://keivan-mirzaei.com/widgets/reference.html#layout).

Adjust the width and spacing in `examples/layout-lab.css`.

```css
layout-lab { --widget-sidebar: 12rem; }
layout-lab::part(controls) { gap: 1rem; }
```

### Style individual buttons

In [gradient descent](https://keivan-mirzaei.com/widgets/index.html#descent-lab), `examples/descent-lab.js` uses `.class('single-step')` for **Take one step** and `.class('run-steps')` for **Run 5 steps**. Each name becomes a CSS part that you can style independently.

`js-widgets.qmd` loads `examples/descent-lab.css` alongside the wave stylesheet. Add these rules to `examples/descent-lab.css` to round the first button and give the second a heavier label.

```css
descent-lab::part(single-step) { border-radius: 1.5rem; }
descent-lab::part(run-steps) { font-weight: 700; }
```

### Choose a widget theme

Calgary is built into `math-widgets.js` and works offline. To [use a custom theme](https://keivan-mirzaei.com/widgets/reference.html#custom-theme), save a file named `my-theme.css` beside the rendered HTML deck. This rule sets the accent color inside the widget.

```css
:host { --widget-accent: #a51650; }
```

Call `s.theme('./my-theme.css');` inside the scene and keep the file with the deck when sharing it. The path is relative to the rendered page. Use `s.theme('calgary');` to restore the built-in theme.

### Make an animated scene

Open `examples/thales-demo.js`. The point and the Play control share the angle θ. Dragging C pauses playback and moves the slider. The triangle and angle marker follow C automatically.

```javascript
MathWidgets.scene('thales-demo', s => {
  const mw = MathWidgets;
  s.bounds(-1.16, 1.16, -0.15, 1.1);
  const A = mw.point(-1, 0), B = mw.point(1, 0);
  const arc = mw.semicircle(A, B);
  const θ = s.play('Arc BC', {
    min: 20, max: 160, value: 55, step: 1, unit: '°'
  });

  const C = arc.point(θ);
  s.attach(A, { label: 'A', dx: 0, dy: 16 });
  s.attach(B, { label: 'B', dx: 0, dy: 16 });
  s.attach(arc);
  s.attach(C, { label: 'C' }).draggable();
  s.attach(mw.triangle(A, C, B), mw.angle(A, C, B));
});
```

To reuse this scene, include the library and the example in your talk’s header.

```yaml
mathslides:
  widgets: [math-widgets.js, examples/thales-demo.js]
```

Then put `widget("thales-demo")` inside a `mathplot` block. To make your own version, copy the example and give it a new filename and a unique hyphenated tag. Use the filename in the header and the tag in the block.

For coordinated animation, see the **Morph curve** button in `examples/bezier-lab.js`. The two control points move together in a single call to `s.play()`. The call to `s.history()` adds Undo, Redo and Reset. For a custom object with its own drawing and behavior, see the `Cup` class in `examples/cups-scene.js`.

### Move a triangle as a group

The [triangle example](https://keivan-mirzaei.com/widgets/index.html#transform-lab) in `examples/transform-lab.js` rotates three vertices together using `s.play(s.group(A, B, C).rotate(90))`. Each step in a sequence uses the latest positions. Here the triangle returns to its original size after a short pause.

```javascript
const vertices = s.group(A, B, C);
s.button('Shrink and return', () => s.sequence(
  vertices.scale(0.5),
  s.wait(350),
  vertices.scale(2)
));
```

### Teach the shortest path in four steps

The slide **Where should the path touch the bank?** in `js-widgets.qmd` uses `examples/shortest-path.js`. Explore [the live figure](https://keivan-mirzaei.com/widgets/index.html#shortest-path) and follow the four numbered sections in its source.

1. Draw a route via the bank. The point created by `bank.point(0.25)` starts a quarter of the way along the bank and stays on the segment. Attach it to the scene and enable dragging with `s.viewOf(P).draggable()`.
2. Measure AP + PB with `A.distanceTo(P) + P.distanceTo(B)`. The function inside the `s.math` formula runs whenever P moves. Ask students to estimate the minimum.
3. Construct A′ with `mw.reflect(A, bank)`. For any P on the bank, AP = A′P. What shape gives the shortest route from A′ to B?
4. Compute the crossing with `mw.intersection(bank, guide)`. Press **Find minimum** to move P there. The reflected route is straight, so the distance is exactly 5.

Try `examples/mirror-lab.js` to explore why AP and A′P agree. Formulas use a subset of TeX rendered as native MathML. They travel with the library and work offline.

### Other libraries

For other libraries, bundle their code and assets into the component script for single-file offline sharing. Slide authors can then copy that script into another talk and use the same `widget(...)` line.

**For component authors.** Register a hyphenated tag with `customElements.define` in a local `.js` script or `.mjs` module. MathSlides creates one element per occurrence and passes the named parameters together to its `params` setter. It sets the initial parameters before attaching the element. A widget that returns a result exposes a `value` getter and dispatches a bubbling `input` event when the participant changes that result. Return plain data such as a number, string, boolean, or record. A slide can read record fields with dot notation. Keep the element's interactive state on that instance. The kit's `widgets/fraction-strip.js` implements this contract with native keyboard controls.

## Embed an existing HTML activity

```mathplot
embed("pendulum.html", "Pendulum simulation", 320)
```

Put the HTML file beside the talk or use a relative path. Quarto reads it at build time and the framework opens it in an isolated frame that permits scripts and forms. For offline sharing, export the activity as a self-contained HTML file with its scripts, styles, and data included. For a hosted activity, supply its HTTPS embed URL. The host must allow embedding and viewers need network access. The second argument names the frame for assistive technology. The optional height is in pixels and defaults to 300. An embedded activity manages its own state. Use a custom widget when other elements on the slide need to read or change that state.

## How the pieces fit

- **Slide authoring.** Quarto and Reveal.js handle headings, LaTeX, columns, incremental reveals, speaker notes, and navigation. The MathSlides format supplies lecture styling and offline export defaults. An existing Quarto Reveal.js talk can also add just `filters: [mathslides]` to keep its own format settings.
- **Compilation.** The Lua filter finds fenced `mathplot` blocks. The compiler checks declarations, names, and formulas, and emits a figure specification. Errors identify the figure and line within the block.
- **Interaction.** The browser mounts controls, outputs, and custom elements from the specification. It evaluates expressions in declaration order when an input changes. Custom elements and frames keep their identity and state while the surrounding block updates.

Share a mathplot widget by distributing its definition and an example `use` block. For a Web Component, distribute its registered component script and the `widget(...)` line that calls it. The language implementation lives in `compiler.lua` and `figure.js`. The shared styles live in `lecture.scss` for slides and `figure.css` for activities.

You may use and adapt the included MathSlides framework and examples to create, present, and share your own talks, including the framework embedded in the rendered slides.
