---
layout: page
title: Write an interactive math talk
section: presentations
permalink: /presentations/write-a-talk/
description: Use MathSlides to write slides, equations, and interactive figures in one Quarto text file.
search: true
---
The optimization lecture uses two bell curves to show what KL divergence measures. With MathSlides, you can write both curves, the sliders that change them, and the rule for a reset button directly in a Quarto text file. The kit also includes editable talks on gradient descent, waves, and fractions. [See the original KL figure]({{ '/presentations/one-optimization-problem/' | relative_url }}#kl-divergence){: data-full-navigation="true"}.

<a href="mathslides.zip" download>Download MathSlides and the examples</a> · <a href="gaussian-kl.html" data-full-navigation>Try the KL figure</a> · <a href="one-step.html" data-full-navigation>Try gradient descent</a> · <a href="widgets.html" data-full-navigation>Try the fraction strip</a>

## Add a JavaScript widget

The starter talks above work on their own. For a JavaScript figure, download <a href="{{ '/widgets/math-widgets.js' | relative_url }}" download>math-widgets.js</a> and place it beside `js-widgets.qmd` in the extracted MathSlides kit. The kit includes the example scripts and styles in `examples/`.

Run `quarto preview js-widgets.qmd` to explore the talk. In <a href="{{ '/widgets/index.html' | relative_url }}#tangent-lab" data-full-navigation>Tangent lines</a>, **Start** draws the sine curve and **Next** reveals the tangent. Each call to `s.step()` in `examples/tangent-lab.js` adds a stage. The point stays draggable between stages.

<a href="{{ '/widgets/js-widgets.html' | relative_url }}" data-full-navigation>Try the slides</a> · <a href="{{ '/widgets/' | relative_url }}" data-full-navigation>Browse examples and code</a> · [Lessons]({{ '/learning/mathwidgets/' | relative_url }}) · <a href="{{ '/widgets/reference.html' | relative_url }}" data-full-navigation>API reference</a>

### Put a figure on a slide

Save this example as `my-wave.qmd` beside `js-widgets.qmd`. The header loads the library, the figure’s definition and its stylesheet. The name in `widget()` matches the tag in `MathWidgets.scene()`.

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

Run `quarto preview my-wave.qmd`. To use your own figure, copy the JavaScript from a gallery example into a file, update the header and change the tag in `widget()`. Include the `css` line only when you use a separate stylesheet.

### Place and style the controls

The [Arrange the controls]({{ '/learning/mathwidgets/layout-and-style/arrange-the-controls/' | relative_url }}) lesson shows how the wave’s controls fit around the graph. To move them to the left, replace the `s.layout()` call in `examples/layout-lab.js`.

```javascript
s.layout({ controls: 'left', formula: 'top', results: 'bottom' });
```

To change the spacing between controls, add this rule to `examples/layout-lab.css`.

```css
layout-lab::part(controls) { gap: 1rem; }
```

In <a href="{{ '/widgets/index.html' | relative_url }}#descent-lab" data-full-navigation>gradient descent</a>, `.class('single-step')` names **Take one step** and `.class('run-steps')` names **Run 5 steps**. To round just the first button, add this rule to `examples/descent-lab.css`.

```css
descent-lab::part(single-step) { border-radius: 1.5rem; }
```

Calgary comes with `math-widgets.js` and works offline. To share a custom theme across slides, put your stylesheet beside the rendered page and add `s.theme('./my-theme.css');` inside the scene. <a href="{{ '/widgets/reference.html' | relative_url }}#themes" data-full-navigation>Compare themes</a>.

## Write a reusable widget

Open `gaussian-kl.qmd` in a text editor. In the block beginning with `define GaussianKL(startMean=1, startSpread=1)`, you can change the mean and spread sliders, the density formula, the shading, or the KL calculation. This line gives the “Match reference” button its behavior.

~~~~markdown
on button("Match reference") set mean = 0, spread = 1
~~~~

Place an instance on a slide by writing the following block. It starts the distribution at the same mean as the reference with half its spread. Each instance has its own controls. <a href="gaussian-kl.qmd" download>Download the complete widget definition and both slides</a>.

~~~~markdown
```mathplot
use GaussianKL(startMean=0, startSpread=0.5)
```
~~~~

## Open the starter

Install Quarto, unzip `mathslides.zip`, and open a terminal in the folder containing `one-step.qmd`. Run the command below. The browser preview refreshes as you save changes in your text editor. [Get Quarto](https://quarto.org/docs/get-started/).

```sh
quarto preview one-step.qmd
```

Press Ctrl+C in the terminal to stop the preview before starting another talk.

## Write a slide

Create a text file called `my-talk.qmd` alongside `one-step.qmd` and the `_extensions` folder. Type this complete talk into it. The first two settings give it a title and select the MathSlides format.

```markdown
---
title: "My first math talk"
format: mathslides-revealjs
---

## What happens at the bottom?

Start at $x_0=0$ on the curve $G(x)=x^2/2$. Where does one gradient step take us?

. . .

$$
x_1 = x_0(1-\eta) = 0.
$$
```

Run `quarto preview my-talk.qmd`. Each `##` heading starts a slide. Use `$...$` for inline math and `$$...$$` for a displayed equation. The spaced dots pause the slide until you advance.

## Connect a slider to an equation

Add a new slide heading to your file, then paste the figure below it. Write its bounds, the quantity the audience can change, and the function you want to plot. You can use names from earlier lines to place a point on the curve.

~~~~markdown
```mathplot
title: Cost after one step
x: -2.2 .. 2.2
y: -0.2 .. 2.2
eta = slider(0, 2, 0.5, 0.05)
G(x) = x^2 / 2
p = 2*(1-eta)
point(p, G(p))
```
~~~~

`slider(min, max, initial, step)` creates the control. Moving it updates `p` and the point at `(p, G(p))`. Try changing the initial value from 0.5 to 1.5. The dot now starts at −1 instead of +1. Its height is still 0.5.

For a side-by-side layout, see the last slide of `one-step.qmd`. Inside Quarto’s `.columns` block, the first `.column` holds the equation and the second holds the plot. The `width` on each column sets its share of the slide. That figure adds `k = play(0, 8, 0, 1)` to animate eight successive steps. [Quarto’s column syntax](https://quarto.org/docs/presentations/revealjs/#multiple-columns).

## Animate a wave

Open `waves.qmd` to see the same pieces used for a traveling wave. Its line `t = play(0, 6.28, 0, 0.02)` adds playback to a time control. The curve `W(x) = a*cos(x-t)` reads the time and a second slider for amplitude. The point `point(t, W(t))` follows a crest. Try replacing `x-t` with `x-2*t` and changing the point to `point(2*t, W(2*t))`. Press Play to see how long the crest stays in view.

```sh
quarto preview waves.qmd
```

## Add an audience activity

A `mathplot` block can also hold just inputs and results. In the fractions talk a button counts pieces, a menu chooses the size of each piece, and a readout reports how many wholes they make. For an open question, use `text("My prediction")` to collect an answer or `toggle(false)` to reveal an explanation. <a href="widgets.qmd" download>Read the fractions example</a>.

You can also connect a browser component to mathplot. The fraction strip accepts 1–12 equal parts. Tapping a piece shades through it and updates the fraction. These three lines connect the strip to a number input and a readout.

~~~~markdown
```mathplot
n = number(4)
part = widget("fraction-strip", parts=n)
readout("Share of the whole", part.numerator / part.denominator)
```
~~~~

Register the component in the talk header.

```yaml
mathslides:
  widgets: [widgets/fraction-strip.js]
```

The component’s `params` setter receives the current parameters and its `value` getter supplies the result. When someone changes the control, the component dispatches an `input` event so that dependent readouts update. The fraction strip shows the whole implementation, including a labeled keyboard-operable slider. <a href="widgets/fraction-strip.js" download>Download the component</a>.

If you already have a standalone HTML activity, put it beside the talk and write `embed("pendulum.html", "Pendulum simulation", 300)` in a `mathplot` block. The number is its height in pixels. A local activity must contain its own resources to travel offline. You can also use a provider’s HTTPS embed URL for an online activity.

## Reuse and share

Keep `_extensions/mathslides/` with your source when moving a talk into another project, along with any widget files your header lists. The `mathslides-revealjs` format provides the theme, slide settings, and interactions. In an existing Quarto Reveal.js talk, you can enable the interactions by adding `filters: [mathslides]` to its header.

Use a `mathplot` block for a single widget, several linked controls, or a mix of controls and curves. Set both axis ranges when drawing curves or points. Each named function of `x` draws a curve. Add another function to compare curves, or use `point(x, y)` to mark a location. Expressions support arithmetic, `pi`, and functions such as `sin`, `cos`, `exp`, and `sqrt`. [Quarto’s slide guide](https://quarto.org/docs/presentations/revealjs/).

Run `quarto render my-talk.qmd` to make a self-contained HTML talk. Send the HTML to people who want to watch and the source with the extension to people who want to make their own. <a href="one-step.qmd" download>Gradient descent source</a> · <a href="waves.qmd" download>Traveling wave source</a>.
