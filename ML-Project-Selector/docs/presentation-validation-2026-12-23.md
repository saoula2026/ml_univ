# Academic presentation validation (2026-12-23)

## Recovery summary

The earlier orbital/observatory redesign was rejected by the author and is
removed entirely (no globe, orbit navigation, or virtual world). The
conventional slide deck from commit `4e84089` was restored as the foundation
and rebuilt visual-first: sequential slides, assertion titles, one dominant
figure per slide, minimal prose. Dashboard and backend were not changed.

## Slide deck (11 slides, EN/AR, keyboard + fullscreen)

1. Title — Stage A → Reports → Stage B → Product pipeline strip.
2. Roadmap — five-step chevron strip.
3. Research question — ordinary-ML vs meta-learning anatomy diagram +
   schematic 3D meta-feature scatter (positions labelled schematic; the only
   3D element, lazy-loaded, reduced-motion aware).
4. Stage A — train-CV / locked-holdout split bar + six-step pipeline.
5. Meta-example & LODO — anatomy diagram + 72-dot LODO grid (one held out).
6. Corpus — 50/22 donut of 72 datasets; 35 exclusions; 0 failures.
7. Results — top-1/top-3 bars; per-task regret forest plots with 95%
   bootstrap CI whiskers; decision badges (classification: baseline kept,
   learned regret 0.05625 vs global-best 0.03097; regression: learned used,
   0.26041 vs 4.79297; separate scales per task).
8. Inference — 1.000 / 97.2% (70/72) / 91.7% (66/72) bars with failures named.
9. Product — React→FastAPI→core→bundle strip + nine-fixture evidence matrix
   with warnings attached to their rows; bounded-demo caption.
10. Course study — metric gauge bars (independent notebook).
11. Conclusion — built vs limited panels; next-steps strip.

## Scientific sources

`ML-Project-Selector/README.md` and `docs/dashboard-validation-2026-12-22.md`.
All values are centralized in `presentation/src/evidence.ts`. The 3D scatter
positions are schematic and labelled as such; everything else is measured.

## Verification

- `npm test`: 2 files, 8 tests passed (sequential navigation, RTL language
  switch preserving slide, fullscreen control, results values/badges,
  evidence values, deck structure).
- `npm run build`: TypeScript + Vite passed. Main chunk 258 kB (80 kB gzip);
  Three.js split into a lazy chunk loaded only on the question slide.
- Chromium smoke (local): keyboard/dot navigation, results slide content,
  fullscreen enter + Escape exit, Arabic RTL, no console/page errors, no
  horizontal overflow at 390px; screenshots of title, question (3D),
  results, and product slides inspected.
- `git diff --check` passed; dashboard/backend paths unchanged.

## Caveats

- The lazy Three.js chunk still triggers Vite's >500 kB chunk advisory; it
  loads only when the question slide is reached.
- WebGL failure degrades the 3D panel to its legend/caption; all other
  slides are plain DOM/SVG.
