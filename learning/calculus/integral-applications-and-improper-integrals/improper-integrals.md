---
layout: learning-topic
title: "Improper integrals over unbounded intervals"
permalink: /learning/calculus/integral-applications-and-improper-integrals/improper-integrals/
course_key: calculus
module_key: integral-applications-and-improper-integrals
position: "7.3"
description: "Define accumulation over an unbounded interval through limits of definite integrals."
math: true
sitemap: false
---

<!-- This opening and definition accompany the historical note. The remaining lesson development, examples, and practice are still to be authored. -->

So far, our definite integrals have had finite endpoints. To measure accumulation over an unbounded interval, we return to a familiar tool: a limit.

{% include learning/historical-notes/torricelli.html %}

<section class="definition" id="integral-over-an-unbounded-interval" markdown="1">
<p class="element-label">Definition</p>
<h3>An integral over an unbounded interval</h3>

If $$f$$ is continuous on $$[a,\infty)$$, define

$$
\int_a^\infty f(x)\,\mathrm{d}x
=\lim_{b\to\infty}\int_a^b f(x)\,\mathrm{d}x
$$

when the limit exists as a finite real number. In that case the **improper integral converges**; otherwise it **diverges**. The symbol $$\infty$$ indicates a limiting process, rather than a real endpoint to substitute into an antiderivative.

</section>
