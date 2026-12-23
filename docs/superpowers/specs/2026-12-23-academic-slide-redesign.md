# Academic slide redesign — recovery spec (2026-12-23)

## Rejection record
The orbital observatory (Three.js globe/core, orbit rings, node labels, evidence
lenses) is rejected and removed. No planet, orbit navigation, or virtual world.
`ObservatoryScene.tsx`, `observatoryScene.ts`, `EvidenceLens.tsx`,
`ExperimentAtlas.tsx`, `EvidenceVisuals.tsx`, `presentationTypes.ts` are deleted.

## Foundation restored
HEAD slide shell (`App.tsx` @4e84089 lineage) + `slides.tsx` `buildSlides(lang)`:
sequential deck, kicker/title/content per slide, keyboard (arrows RTL-aware,
Home/End/Space/PageUp/Down), dots+progress, prev/next, EN/AR, light/dark,
`aria-live`. Additions: Fullscreen button (request/exit on `.deck`,
`fullscreenchange` state, Esc handled by browser), larger type scale.

## Reference techniques (Stanford CS224W/CS231n/CS230 lecture style)
1. Assertion-style slide titles (the message is the headline).
2. One figure dominates; prose reduced to labels + one takeaway line.
3. Roadmap slide right after the question.
4. Cumulative diagram language: same node/box colors recur across slides.
5. Results as charts with uncertainty (bars, CI whiskers), never bare tables.
6. Limits shown beside results, same visual weight.

## Slide plan (11)
1. Title — Stage A→B pipeline strip diagram.
2. Roadmap — 5 chevrons (Question, Protocol, Corpus+LODO, Results, Limits/Product).
3. Question — two-column anatomy diagram (rows→model vs datasets→meta-features→recommendation),
   schematic 3D meta-feature scatter panel (labelled schematic, axes n/features/entropy).
4. Stage A — 6-step leakage-safe pipeline + train-CV/holdout split bar.
5. Meta-example & LODO — meta-example anatomy diagram + LODO dot-grid (72, one held out/fold).
6. Corpus — 50/22 donut + stat cards (72, 35 exclusions, 0 failures).
7. Results — top-1/top-3 bars; per-task regret forest plots with 95% CI whiskers
   (separate scales per task); decision badges (baseline vs learned).
8. Inference — 1.000 / 97.2% / 91.7% as large bars; failure annotations.
9. Upload evidence — 9-fixture matrix (task × winner × key metric), warnings flagged;
   bounded-demo caption. Dashboard architecture strip.
10. Course study — metric gauge bars (independent notebook).
11. Conclusion — built vs limited two panels, next-steps strip. Takeaway line only.

## Evidence rules
All numbers from `evidence.ts` data (retained, observatory types removed) and
`docs/dashboard-validation-2026-12-22.md` / README. No invented metrics.
Schematic 3D points are labelled schematic, never presented as measured data.
Fixtures are bounded demo evidence, not generalization claims.

## Verification
vitest (navigation, language-preserves-slide, fullscreen button, evidence
values), `tsc+vite build`, Chromium smoke (keyboard nav, fullscreen enter/exit,
RTL, no console errors, 390px no overflow), screenshots of results slide.
Dashboard/backend untouched.
