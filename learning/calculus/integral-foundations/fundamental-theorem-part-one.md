---
layout: learning-topic
title: "Fundamental theorem of calculus: differentiating accumulation"
permalink: /learning/calculus/integral-foundations/fundamental-theorem-part-one/
course_key: calculus
module_key: integral-foundations
position: "5.5"
description: "How differentiating an accumulated integral recovers the original function."
math: true
sitemap: false
---

<!-- This opening and theorem statement accompany the approved historical note. The remaining lesson development is still to be authored. Prerequisites: Antiderivatives, definite integrals, continuity, and derivatives. -->

We have studied antiderivatives and definite integrals separately. We are now ready to discover the connection between them.

{% include learning/historical-notes/newton-leibniz.html %}

<section class="theorem" id="fundamental-theorem-part-one" markdown="1">
<p class="element-label">Theorem</p>
<h3>Fundamental theorem of calculus: differentiating accumulation</h3>

Let $$f$$ be continuous on $$[a,b]$$, and define

$$
A(x)=\int_a^x f(t)\,\mathrm{d}t.
$$

Then, for every $$x\in(a,b)$$,

$$
A^{\prime}(x)=f(x).
$$

</section>
