# Almost Obvious

A Jekyll website for mathematical problems, explorations, research, puzzles, and study gadgets. Edit the source files below; Jekyll builds the pages, navigation, search index, feed, and sitemap.

## Start with the file you want to change

| Change | File or folder |
| --- | --- |
| A problem or exploration | `_posts/` — find the dated filename matching its title |
| Research | `_research/` |
| Presentations | Web lectures live in `_presentations/`. For hand-written Quarto decks with graphs and interactive widgets, use the [MathSlides guide and examples](presentations/write-a-talk/index.md). |
| Reusable JavaScript widgets | [MathWidgets page](mathwidgets/index.html), [gallery](widgets/index.html), [API](widgets/reference.html), and [examples](widgets/examples/) |
| Biography or contact details | `about.md`, `_config.yml` |
| Homepage | `index.html`, `_data/home_sections.yml` |
| Learning topics | `learning/`, `_layouts/learning-topic.html` — see [the learning guide](docs/learning-roadmap.md) and [starter](docs/templates/learning-topic.md) |
| Menu links | `_data/navigation.yml` |
| Puzzle or gadget catalogue | `_data/puzzles.yml`, `_data/gadgets.yml` |
| Applications and app support | `_data/applications.yml`, `applications/`, `laser-pointer/` |
| Artwork | `assets/images/`, `assets/figures/` — edit the SVG itself |
| Shared appearance | `assets/css/site.css` |

The [directory map](docs/site-map.md) explains the remaining folders and shared code. The [writing guide](docs/writing.md) has copyable examples. The [design standards](docs/element-standards.md) collect the writing, artwork, and interaction conventions.

Use the interactive web deck with the axis-free path comparison on slide 7 as the current version of “One Optimization Problem, Several Ways to See It” for the Eric Milner Prize Lecture. Use the shared `my-next-talk(2).pdf` as the reference for the mathematical presentation. [Lecture source](_presentations/one-optimization-problem.html)

The [MathSlides reference](docs/presentations/mathslides.md) documents the format and widget syntax. From `presentations/write-a-talk/`, run `quarto render gaussian-kl.qmd`, `quarto render one-step.qmd`, and `quarto render widgets.qmd` to refresh the public previews. From the repository root, run `python3 scripts/package_mathslides.py` to rebuild the source download. Keep the blank first line in the downloadable `.qmd` files so Jekyll serves their source intact.

## MathWidgets

Create mathematical objects with [MathWidgets](https://github.com/Keivan-Mirzaei/Keivan-Mirzaei.github.io/tree/main/widgets) and draw them with a scene. Download the same [math-widgets.js](widgets/math-widgets.js) the examples use. Pick a figure in the [example gallery](widgets/index.html), copy its HTML and save it as `index.html` beside `math-widgets.js`. Examples with formulas also use `mathjax-svg.js` for TeX typography. Both scripts and the built-in [Calgary theme](widgets/themes/calgary.css) work offline.

The [lessons](learning/mathwidgets/) explain how each figure works. The [API reference](widgets/reference.html) covers scenes, controls, [custom themes](widgets/reference.html#custom-theme) and embedding. The gallery and lessons share the [example files](widgets/examples/).

### Maintain the site examples

- Run `python3 scripts/build_widgets.py --check-library ../MathWidgets` to check the browser library, modules, TypeScript declarations, Calgary theme, gallery and Studio files, lessons and README example against a local GitHub checkout.
- Run `node scripts/build_widget_course.mjs` to refresh the lesson pages, or add `--check` to detect stale pages.
- Run `python3 scripts/build_widgets.py` to rebuild the browser library, cup example, lessons and MathSlides kit. This requires Node.js, Python 3 and esbuild. Set `ESBUILD` to its executable path if needed.
- To refresh the [slides](widgets/js-widgets.html), extract the MathSlides kit into a temporary folder, copy this site's `widgets/math-widgets.js` beside `js-widgets.qmd`, render with Quarto and copy `js-widgets.html` back to `widgets/`.

## Preview

Install Ruby 3.3 or newer and Bundler, then run from this folder:

```sh
bundle install
bundle exec jekyll serve --livereload
```

Open <http://127.0.0.1:4000>. Changes rebuild the site and refresh the browser automatically. Refresh an already-open page once after enabling live reload. Restart after changing `_config.yml`.

Open the [presentations index](http://127.0.0.1:4000/presentations/) through this server so Jekyll renders the talk titles, thumbnails, and links. For an offline preview of the widget, open the [standalone Gaussian KL deck](presentations/write-a-talk/gaussian-kl.html) directly in a browser.

## Create content

Copy an existing post or use the optional starter helper:

```sh
python3 scripts/new_post.py "An interesting problem" --type problem --math --difficulty 2
python3 scripts/new_post.py "Following an idea" --type exploration --draft
```

Future post drafts go in `_drafts/`, which the helper creates when needed. Preview with `--drafts`. For unpublished research, use `published: false` and preview with `--unpublished`. See the [writing guide](docs/writing.md#drafts-and-publication) before publishing.

## Check and publish

```sh
bundle exec jekyll build --strict_front_matter
python3 scripts/optimize_build.py
python3 scripts/check_site.py
python3 -m unittest discover -s tests
node --test tests/*.test.mjs
```

The site check also flags assets that no page or runtime dependency uses. GitHub Actions runs these checks on pull requests and pushes. A push to `main` publishes to `keivan-mirzaei.com`; editing locally does not publish. The repository's Pages source must be **GitHub Actions**. `CNAME` and `_config.yml` hold the custom domain.

Keep `Gemfile.lock`, published media, and the compatibility pages in version control. `_site/`, caches, and local dependencies are generated and ignored. Never edit `_site/`; the next build replaces it.

## License

All rights reserved, with limited permission for personal reading and use of the website. Copying, modification, redistribution, and commercial reuse require prior written permission unless separately licensed or otherwise permitted by law. See [LICENSE](LICENSE) for the terms and exceptions, including earlier MIT-licensed versions and separately licensed assets.
