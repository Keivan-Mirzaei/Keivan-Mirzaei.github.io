---
layout: learning-topic
title: "Operations on power series"
permalink: /learning/calculus/sequences-and-power-series/power-series-operations/
course_key: calculus
module_key: sequences-and-power-series
position: "8.5"
description: "Use operations on power series to obtain new expansions, beginning with integration term by term."
math: true
sitemap: false
---

<!-- This opening and integration theorem accompany the historical note. The remaining operations, lesson development, examples, and practice are still to be authored. -->

A power series represents a function through powers that we know how to differentiate and integrate. We now ask when these operations may be performed one term at a time.

{% include learning/historical-notes/mercator.html %}

<section class="theorem" id="integrating-a-power-series" markdown="1">
<p class="element-label">Theorem</p>
<h3>Integrating a power series</h3>

Suppose

$$
f(x)=\sum_{n=0}^{\infty}a_n(x-c)^n
$$

has radius of convergence $$R>0$$. For $$|x-c|<R$$, it can be integrated **term by term**:

$$
\int_c^x f(t)\,\mathrm{d}t
=\sum_{n=0}^{\infty}\frac{a_n}{n+1}(x-c)^{n+1}.
$$

The resulting power series has the same radius of convergence. When $$R$$ is finite, convergence at either endpoint must be checked separately.

</section>
