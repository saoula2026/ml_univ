# Premium Dashboard Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the existing bilingual ML Selector dashboard as a responsive Research Observatory workspace with a coherent light/dark design system and an optional, lazy-loaded 3D-style view of real feature-association data.

**Architecture:** Preserve React 19, TypeScript, Vite, all existing API calls and scientific data contracts. Refactor the large visual surfaces into focused shell/workflow/preview/EDA/results components, keep authoritative charts and tables in accessible 2D SVG/HTML, and add one dynamically imported SVG terrain component using the existing bounded mutual-information matrix. The SVG view avoids a WebGL runtime dependency and 2D remains the accessible fallback.

**Tech Stack:** React 19, TypeScript 5.6, Vite 6, CSS custom properties, SVG/HTML charts. No additional runtime graphics dependency.

## Global Constraints

- Preserve explicit user choice of supervised/unsupervised mode, task, and target; recommendation remains advisory and never auto-runs.
- Do not change ML architecture, API behavior, API payload meanings, or scientific caveats.
- Preserve CSV-only upload, preview bounds, validation, discretization, preprocessing disclosures, metrics, warnings, and result plots.
- Pearson and MI remain feature-association descriptions; the 3D MI view must not imply causality, nonlinearity, whole-dataset truth, or model quality.
- The 2D heatmap/table remains authoritative and available alongside optional SVG terrain.
- 3D-style view must be dynamically loaded, user-controllable, reduced-motion aware, responsive, and use no WebGL/GPU resources.
- Keep English/Arabic and RTL support. Use logical CSS properties and do not reverse mathematical chart axes.
- Initial JS budget: ≤100 KB gzip excluding the optional 3D-style chunk. Optional chunk target: ≤25 KB gzip.
- No unrelated backend, presentation, course-study, or user-dirty-file changes.

---

## File Structure

- Modify `ML-Project-Selector/dashboard/src/App.tsx`: retain orchestration/API state and compose the redesigned workspace.
- Modify `ML-Project-Selector/dashboard/src/styles.css`: load semantic tokens, themes, responsive layout, component states, and chart styling.
- Create `ML-Project-Selector/dashboard/src/theme.ts`: system preference/theme persistence and reduced-motion/viewport eligibility helpers.
- Create `ML-Project-Selector/dashboard/src/components/AppHeader.tsx`: brand, service status, theme toggle, language toggle.
- Create `ML-Project-Selector/dashboard/src/components/WorkflowRail.tsx`: accessible four-stage navigation/status and primary action placement.
- Create `ML-Project-Selector/dashboard/src/components/UploadPanel.tsx`: CSV dropzone, progress, parsing feedback, bounded preview, dimensions.
- Create `ML-Project-Selector/dashboard/src/components/RecommendationPanel.tsx`: advisory recommendation and confirmation/override state.
- Create `ML-Project-Selector/dashboard/src/components/ValidationPanel.tsx`: typed blocking errors, warnings, and discretization controls.
- Create `ML-Project-Selector/dashboard/src/components/PreviewTable.tsx`: head/tail/omitted-middle data table with bounded columns.
- Create `ML-Project-Selector/dashboard/src/components/AssociationTerrain.tsx`: lazy wrapper, eligibility/fallback state, 2D/3D toggle and accessible description.
- Create `ML-Project-Selector/dashboard/src/components/AssociationTerrain3D.tsx`: interactive SVG MI matrix terrain with exact hover/focus value readout.
- Modify `ML-Project-Selector/dashboard/src/EdaView.tsx`: compose interactive 2D matrix, optional terrain, distributions and quality insights.
- Modify `ML-Project-Selector/dashboard/src/ResultView.tsx`: structure result sections with compact navigation while preserving all information and caveats.
- Modify `ML-Project-Selector/dashboard/src/Charts.tsx`: theme-aware accessible SVG chart presentation; no 3D replacement of metrics.
- Modify `ML-Project-Selector/dashboard/src/i18n.ts`: all new theme, navigation, chart, fallback, and accessibility strings in English and Arabic.
- Modify `ML-Project-Selector/dashboard/src/api.ts` only if adding optional AbortSignal support for stale requests; preserve endpoint types and payload contracts.
- Modify `ML-Project-Selector/dashboard/package.json` and lockfile only for test tooling; no graphics runtime dependency is needed.
- Modify `ML-Project-Selector/dashboard/index.html`: only if a small pre-paint theme initialization is needed to prevent theme flash.
- Add `ML-Project-Selector/dashboard/src/theme.test.ts` and Vitest config/scripts for deterministic theme and eligibility tests.
- Add `ML-Project-Selector/dashboard/e2e/dashboard.spec.ts` and Playwright config for fixture-driven bilingual, responsive, recommendation, and fallback smoke tests.

## Task 1: Design tokens, themes, and test harness

**Files:** `dashboard/src/theme.ts`, `dashboard/src/styles.css`, `dashboard/src/i18n.ts`, `dashboard/index.html` (conditional), `dashboard/package.json`, dashboard lockfile, `dashboard/vite.config.ts` (test config only), `dashboard/src/theme.test.ts`.

- [x] Add tests for system/default theme, persisted override, and reduced-motion/viewport eligibility.
- [x] Verify the test harness red state before implementing helpers.
- [x] Add Vitest/jsdom and test scripts without changing production build behavior.
- [x] Implement theme resolution/persistence and `is3dEligible({reducedMotion, width})` with `width >= 768` eligibility.
- [x] Add semantic light/dark tokens for text, surfaces, borders, accent, status, chart colors, focus, and shadow.
- [x] Add system preference, persisted manual theme, and bilingual/RTL control strings.
- [x] Run frontend tests and production build.

## Task 2: Workspace shell and workflow navigation

**Files:** `dashboard/src/components/AppHeader.tsx`, `dashboard/src/components/WorkflowRail.tsx`, `dashboard/src/App.tsx`, `dashboard/src/styles.css`, `dashboard/src/i18n.ts`.

- [x] Test labelled header controls and workflow navigation semantics.
- [x] Compose header, workflow rail, and workspace while preserving API calls/contracts.
- [x] Implement service/model status and accessible theme/language controls.
- [x] Implement Dataset → Configure → Explore → Results anchor navigation.
- [x] Add desktop, tablet, and mobile layouts with a reachable sticky run action.
- [x] Add focus-visible/interaction states and RTL-safe logical properties.
- [x] Run component tests/build; no API endpoints or types changed.

## Task 3: Upload and bounded preview experience

**Files:** `dashboard/src/components/UploadPanel.tsx`, `dashboard/src/components/PreviewTable.tsx`, `dashboard/src/App.tsx`, `dashboard/src/styles.css`, `dashboard/src/i18n.ts`.

- [x] Test CSV accept hint, progress, head/tail, omitted-row and omitted-column display.
- [x] Extract upload/preview presentation without changing API sequencing.
- [x] Route picker and drag/drop through the same file handler.
- [x] Keep semantic tables, scroll regions, captions, and omitted-row notice.
- [x] Display dimensions, parse metadata, warnings, and column profile from existing response fields.
- [x] Run upload tests and production build.

## Task 4: Advisory recommendation and validation surfaces

**Files:** `dashboard/src/components/RecommendationPanel.tsx`, `dashboard/src/components/ValidationPanel.tsx`, `dashboard/src/App.tsx`, `dashboard/src/styles.css`, `dashboard/src/i18n.ts`.

- [x] Test advisory status, explicit acceptance, and validation errors/warnings.
- [x] Extract recommendation presentation and Accept/Keep Manual actions.
- [x] Keep suggestions pending user choice; upload never accepts or runs analysis.
- [x] Retain server-authorized discretization controls and typed validation display.
- [x] Ensure unsupervised mode clears target/discretization selection.
- [x] Run component tests and production build.

## Task 5: EDA workspace and optional 3D terrain

**Files:** `dashboard/src/components/AssociationTerrain.tsx`, `dashboard/src/components/AssociationTerrain3D.tsx`, `dashboard/src/EdaView.tsx`, `dashboard/src/Charts.tsx`, `dashboard/src/styles.css`, `dashboard/src/i18n.ts`, `dashboard/package.json`, lockfile.

- [x] Test 2D default, reduced-motion/narrow-width fallback, accessible toggle, and exact-value table.
- [x] Lazy-load SVG terrain only after an eligible explicit selection.
- [x] Render discrete returned MI pairs and expose exact values on focus/hover.
- [x] Provide accessible viewpoint rotation, fixed aspect ratio, and no autonomous animation.
- [x] Keep an exact numerical table and scientific scope caveat.
- [x] Preserve existing 2D heatmaps, distributions, and quality insights.
- [x] Run tests/build; main JS 91.14 KB gzip and optional terrain chunk 1.08 KB gzip.

## Task 6: Results dashboard refinement

**Files:** `dashboard/src/ResultView.tsx`, `dashboard/src/Charts.tsx`, `dashboard/src/styles.css`, `dashboard/src/i18n.ts`.

- [x] Add compact result navigation for overview, winner, ranking, diagnostics, and protocol.
- [x] Preserve existing result fields, warnings, rationale, intervals, and task-specific charts.
- [x] Apply semantic chart colors and retain SVG/HTML and numerical labels.
- [x] Keep detailed sections addressable by anchors.
- [x] Run frontend tests and production build.

## Task 7: Responsive, RTL, accessibility, and end-to-end QA

**Files:** `dashboard/playwright.config.ts`, `dashboard/e2e/dashboard.spec.ts`, component tests, `dashboard/src/styles.css`, `dashboard/src/i18n.ts`, dashboard package scripts.

- [x] Add Playwright configuration and use available Chromium.
- [x] Add deterministic upload → accept recommendation → run → results smoke test.
- [x] Check 1440×900, 900×900, and 390×844 overflow/run-control reachability.
- [x] Check Arabic locale and RTL navigation.
- [x] Test reduced-motion/narrow-width fallback and lazy terrain import.
- [x] Run frontend tests/build, full Python suite, and E2E suite.
- [x] Record sizes: initial JS 91.14 KB gzip; lazy terrain chunk 1.08 KB gzip.

## Acceptance Criteria

- Existing scientific/API behaviors and all 50 backend tests remain unchanged and pass.
- Recommendation is advisory, accept/override is explicit, and unsupervised mode has no target inference/selection.
- Preview, parsing, operations, warnings, results, and scientific caveats remain present.
- The 2D matrix remains available at all times, including narrow viewports and reduced-motion preference; the optional terrain needs no WebGL.
- Optional 3D-style terrain represents returned MI pairs discretely and displays exact values; no interpolation is presented as measured.
- Light/dark themes, English/Arabic, RTL, keyboard interaction, reduced motion, and the stated responsive viewports pass.
- Initial bundle ≤100 KB gzip; lazy terrain bundle ≤25 KB gzip.
- The optional terrain has no renderer resources or animation loop to leak.
