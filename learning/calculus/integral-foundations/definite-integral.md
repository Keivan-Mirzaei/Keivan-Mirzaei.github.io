---
layout: learning-topic
title: "Definite integrals and their properties"
permalink: /learning/calculus/integral-foundations/definite-integral/
course_key: calculus
module_key: integral-foundations
position: "5.4"
description: "Define signed accumulation and use interval additivity, linearity, and comparison to reason about definite integrals."
epigraph:
  text: "…mathematics is the art of giving the same name to different things."
  author: "Henri Poincaré"
  source: "Science and Method, Book I, Chapter II, The Future of Mathematics; in The Foundations of Science (1913), translated by George Bruce Halsted, p. 375. Excerpt."
  source_url: "https://www.gutenberg.org/files/39713/39713-h/39713-h.htm"
math: true
topic_script: /assets/js/learning-definite-integral.js
sitemap: false
exercises:
  - text: 'If \(\int_2^5 f(x)\,dx=7\), what is \(\int_2^5 f(t)\,dt\)?'
    options: ['\(7+C\)', '\(7\)', '\(f(5)-f(2)\)']
    correct: 1
    why: 'Renaming the integration variable does not change the function, interval, or value. A definite integral is a number, with no arbitrary constant added.'
  - text: 'If \(\int_{-2}^3 f(x)\,dx=-4\), what is \(\int_3^{-2}f(x)\,dx\)?'
    options: ['\(-4\)', '\(0\)', '\(4\)']
    correct: 2
    why: 'Reversing the limits changes the sign of the integral, so the value is \(-(-4)=4\).'
  - text: 'Suppose \(\int_0^2 f(x)\,dx=5\) and \(\int_0^5 f(x)\,dx=2\). Find \(\int_2^5 f(x)\,dx\).'
    options: ['\(-3\)', '\(3\)', '\(7\)']
    correct: 0
    why: 'Interval additivity gives \(5+\int_2^5 f(x)\,dx=2\). The remaining interval contributes \(-3\); signed contributions need not be positive.'
  - text: 'Continuous functions satisfy \(\int_0^2 f(x)\,dx=2\) and \(\int_0^2 g(x)\,dx=3\). Which conclusion is guaranteed?'
    options: ['\(\int_0^2 f(x)g(x)\,dx=6\)', '\(\int_0^2(f(x))^2\,dx=4\)', '\(\int_0^2(2f(x)-g(x))\,dx=1\)']
    correct: 2
    why: 'Linearity gives \(2(2)-3=1\). Products and squares do not obey the same rule: the constant functions \(f=1\) and \(g=3/2\) satisfy the given integrals, but their product integrates to \(3\) and the square of \(f\) integrates to \(2\).'
  - text: 'A continuous function satisfies \(2\le f(x)\le5\) on \([1,4]\). Which bound follows for \(I=\int_4^1 f(x)\,dx\)?'
    options: ['\(6\le I\le15\)', '\(-15\le I\le-6\)', '\(-5\le I\le-2\)']
    correct: 1
    why: 'The forward integral is between \(2(4-1)=6\) and \(5(4-1)=15\). Reversing the limits negates every value in that interval, giving \(-15\le I\le-6\).'
  - text: 'If \(\int_0^3 f(x)\,dx=-4\), which value could \(\int_0^3|f(x)|\,dx\) have?'
    options: ['\(-4\)', '\(2\)', '\(6\)']
    correct: 2
    why: 'Total geometric area is at least the absolute value of the signed total, so it is at least \(4\). A positive area of \(1\) and a negative contribution of \(-5\) give signed total \(-4\) and total area \(6\).'
  - text: 'A continuous function is nonnegative on \([0,2]\), and \(\int_0^2 f(x)\,dx=0\). What must be true?'
    options: ['\(f\) is zero everywhere on \([0,2]\)', '\(f\) has both positive and negative values', '\(f\) can be positive on a small interval']
    correct: 0
    why: 'There are no negative contributions to cancel positive ones. If \(f\) were positive at any point, continuity would keep it above some positive constant on a neighbouring interval, giving a positive integral. Thus it must be zero everywhere.'
---

<!-- Prerequisites: Lower and upper sums, arbitrary Riemann sums, mesh and the continuous nonnegative area limit; signed area; continuity; triangle and rectangle area. Established here: The definite integral for continuous real-valued functions; notation and the integration variable; equal and reversed limits; interval additivity, linearity, comparison, constant bounds, and the absolute-value inequality. No fundamental theorem or evaluation by antiderivatives is used. -->

## Back at the start—but how far did it travel?

A cart moves along a straight track with velocity $$v(t)=2-t$$ metres per second for $$0\le t\le5$$. Positive velocity means rightward motion; negative velocity means leftward motion. After setting off, when does it first return to its starting point, and how far has it travelled by then?

Each small product $$v(t)\Delta t$$ estimates a signed change in position. Their limiting sum gives the **displacement** from the start; counting every movement positively gives the **distance travelled**.

{% include learning/definite-integral.html %}

The cart turns round at $$t=2$$. After that, its distance travelled keeps growing while its displacement decreases. We need a way to record the signed accumulation over a chosen interval. That is what a definite integral does.

## The definite integral

<aside class="definition" markdown="1">
<p class="element-label">Definition</p>
<h3>A limit of signed sums</h3>

For a continuous function $$f$$ on $$[a,b]$$ with $$a<b$$, the **definite integral** is

$$
\begin{gathered}
\int_a^b f(x)\,dx\\
=\lim_{\lVert P\rVert\to0}\sum_{i=1}^n f(x_i^*)\Delta x_i.
\end{gathered}
$$

It is also the common limit of the lower and upper sums. Continuity guarantees this limit, including when $$f$$ takes negative values.

The numbers $$a$$ and $$b$$ are the **limits of integration**; $$f$$ is the **integrand**. The notation $$dx$$ identifies the variable whose increments supply the strip widths.

</aside>

With $$f,a,b$$ fixed, a definite integral is a number; no arbitrary constant $$C$$ is added. The integration variable is a placeholder, so renaming it changes nothing:

$$
\int_a^b f(x)\,dx=\int_a^b f(t)\,dt.
$$

<details class="disclosure" markdown="1">
<summary>Why the signed limit exists (optional)</summary>

A continuous function on a closed interval has a minimum $$m$$. Thus $$f-m\ge0$$, so the previous lesson's area theorem applies to $$f-m$$. Every Riemann sum for $$f$$ differs from the corresponding sum for $$f-m$$ by the same number:

$$
\sum_{i=1}^n m\Delta x_i=m(b-a).
$$

Adding this fixed number to the common limit for $$f-m$$ gives a common limit for $$f$$. The same shift applies to its lower and upper sums.

</details>

<section class="worked" markdown="1">
<p class="element-label">Example 1</p>
<h3>Answer the cart's two questions</h3>

At $$T=4$$ in the opening figure, the two shaded triangles each have base $$2$$ seconds and height $$2$$ metres per second, so each has area $$2$$ metres. The displacement is

$$
\int_0^4(2-t)\,dt=2-2=0\,\mathrm m.
$$

The cart returns to its start. Its distance travelled counts both parts positively:

$$
\int_0^4|2-t|\,dt=2+2=4\,\mathrm m.
$$

A zero integral can therefore describe a journey with plenty of motion: the positive and negative contributions cancel.

</section>

For $$a<b$$, taking the absolute value of the function counts all regions positively. Consequently,

$$
\left|\int_a^b f(x)\,dx\right|
\le\int_a^b |f(x)|\,dx.
$$

## Limits and direction

An interval of zero width contributes nothing. Reversing the limits reverses the sign. We define

$$
\begin{gathered}
\int_a^a f(x)\,dx=0,\\
\int_b^a f(x)\,dx=-\int_a^b f(x)\,dx.
\end{gathered}
$$

For example, $$\int_2^0(2-t)\,dt=-2$$, the negative of the cart's displacement over its first two seconds. For a constant function $$f(x)=k$$, rectangle area and this sign convention give

$$
\int_a^b k\,dx=k(b-a).
$$

This formula holds in either direction.

## Splitting and combining

<section class="theorem" markdown="1">
<p class="element-label">Properties</p>
<h3>Additivity and linearity</h3>

For continuous functions, we may split an interval at any $$c$$ with $$a\le c\le b$$:

$$
\begin{aligned}
\int_a^b f(x)\,dx
&=\int_a^c f(x)\,dx\\
&\quad+\int_c^b f(x)\,dx.
\end{aligned}
$$

For the cart, splitting at $$t=2$$ separates the rightward and leftward parts of the journey. Their signed displacements add to the displacement for the whole trip.

We may also combine functions using any real constants $$\alpha,\beta$$:

$$
\begin{aligned}
&\int_a^b\bigl(\alpha f(x)+\beta g(x)\bigr)\,dx\\
&\quad=\alpha\int_a^b f(x)\,dx\\
&\qquad+\beta\int_a^b g(x)\,dx.
\end{aligned}
$$

<details class="disclosure" markdown="1">
<summary>Why these properties hold (optional)</summary>

For interval additivity with $$a<c<b$$, choose partitions containing $$c$$. Each Riemann sum splits into the sums on $$[a,c]$$ and $$[c,b]$$. As the mesh tends to zero, their limits add. When $$c$$ is an endpoint, one integral is zero.

For linearity, use the same partition and sample points for both functions. Distributing each strip width gives

$$
\begin{aligned}
&\sum_{i=1}^n\bigl(\alpha f(x_i^*)+\beta g(x_i^*)\bigr)\Delta x_i\\
&\quad=\alpha\sum_{i=1}^n f(x_i^*)\Delta x_i\\
&\qquad+\beta\sum_{i=1}^n g(x_i^*)\Delta x_i.
\end{aligned}
$$

Taking limits proves the formula. Negative constants are allowed: the argument uses signed Riemann sums.

</details>
</section>

<section class="worked" markdown="1">
<p class="element-label">Example 2</p>
<h3>Use a known integral</h3>

Suppose $$f$$ is continuous on $$[1,4]$$ and $$\int_1^4 f(x)\,dx=5$$. Find the integral of $$2f(x)-3$$ over the same interval.

Linearity and the constant-function formula give

$$
\begin{gathered}
\int_1^4\bigl(2f(x)-3\bigr)\,dx\\
=2(5)-3(4-1)=1.
\end{gathered}
$$

The constant term contributes $$-3$$ times the interval's length, not just $$-3$$. No formula for $$f$$ is needed.

</section>

## Comparing integrals

<section class="theorem" markdown="1">
<p class="element-label">Property</p>
<h3>Order is preserved</h3>

Let $$a<b$$. If continuous functions satisfy $$f(x)\le g(x)$$ throughout $$[a,b]$$, then

$$
\int_a^b f(x)\,dx\le\int_a^b g(x)\,dx.
$$

Each strip width is positive, so the inequality holds between corresponding Riemann sums and passes to their limits. In particular, a nonnegative function has a nonnegative integral when the limits run from smaller to larger.

</section>

<section class="worked" markdown="1">
<p class="element-label">Example 3</p>
<h3>Bound an integral without evaluating it</h3>

On $$[0,2]$$, we have $$0\le x^2\le4$$. Thus

$$
\frac15\le\frac1{1+x^2}\le1.
$$

Compare with the two constant functions. Their integrals are their heights times the interval's length, so

$$
\frac25\le\int_0^2\frac1{1+x^2}\,dx\le2.
$$

More generally, if $$m\le f(x)\le M$$ on $$[a,b]$$ with $$a<b$$, then

$$
\begin{gathered}
m(b-a)\le\int_a^b f(x)\,dx,\\
\int_a^b f(x)\,dx\le M(b-a).
\end{gathered}
$$

</section>
