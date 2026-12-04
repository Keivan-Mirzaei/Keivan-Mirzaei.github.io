---
title: "Estimating Building Area from Noisy Floor Plans"
description: "A combinatorial method for estimating floor area from noisy architectural drawings, developed with CompliLogic through Math to Power Industry."
kind: Industry project
institution: "CompliLogic · Math to Power Industry"
year: 2024
tags: [computational geometry, combinatorics, image processing, floor plans]
links:
  - label: Beamer slides
    url: /assets/presentations/noisy-area-estimation.pdf
  - label: M2PI project
    url: https://m2pi.ca/project/2024/compilogic/
---

## The problem

A floor plan can contain faint walls, breaks in boundary lines, and marks that are unrelated to the building perimeter. We worked with CompliLogic to estimate the enclosed floor area from drawings like these. The estimate was one input to the broader project on identifying construction requirements.

## How the method works

We smooth and filter each drawing to emphasize bold wall strokes. We then align the drawings and place them on a common grid with a known physical scale. From a cell’s center, we count how many times a line segment to a known exterior point crosses the retained wall trace. An odd count votes **inside** and an even count votes **outside**.

Noise can change the count along a single direction. We repeat the test from several exterior reference points and take the majority vote. For example, five inside votes out of seven classify a cell as inside. We then multiply the number of inside cells by the area of one cell.

<figure class="media-figure">
  <img src="{{ '/assets/figures/noisy-area-estimation.svg' | relative_url }}" alt="A broken wall trace, seven crossing tests for one grid cell, and a shaded footprint formed from the cells classified as inside." loading="lazy" decoding="async">
  <figcaption>A synthetic floor plan illustrates how the crossing votes turn a noisy wall trace into a countable footprint.</figcaption>
</figure>

The combinatorial method gave highly accurate area estimates in the project.

## Project team and recognition

I worked with Mathew Lewis, Ashna Wright, and Akina Kuperus on the 2024 CompliLogic project. [Math to Power Industry project record](https://m2pi.ca/project/2024/compilogic/)

I received the **Math to Power Industry Student Stipend Award** in 2024. [University of Calgary profile](https://science.ucalgary.ca/mathematics-statistics/about/history/eric-milner-biography/scholarship-and-prizes-2026)
