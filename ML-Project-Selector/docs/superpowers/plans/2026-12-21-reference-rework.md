# Reference-led UI and upload repair

**Goal:** Repair the reproduced live CSV integration failure and replace the scrolling explainer with an actual academic slide deck.

**Architecture:** Keep FastAPI/job evaluation unchanged. Use a tested response boundary in the dashboard, one configurable Vite API proxy for development and preview, and a static React deck with native SVG teaching diagrams. No copied SOC domain logic, invented experiment values, or uploaded data in the deck.

**Constraints:** Work on `feature/phase-6-reference-rework`. Preserve winner-only holdout and all course folders. No main merge/push. The original master prompt remains unavailable. Gemini is not available in the configured model inventory; do not claim Gemini authorship.

## Confirmed failures

- Live `POST :5175/api/inspect-csv` returns empty 404; direct `:8000/api/inspect-csv` returns JSON 404. Running Uvicorn predates the inspection route; running Vite configuration does not proxy it.
- Dashboard calls `res.json()` before checking status/body, masking the HTTP failure with a JSON syntax error.
- Previous screenshot acceptance covered no actual upload or results.
- README names the wrong dashboard port, describes removed deck controls, and incorrectly says categorical features are rejected.

## Art direction and reference interpretation

Use AEGIS's operational hierarchy, bounded panels, status labels, and paired console/evidence views—not its security probes, simulated telemetry, or results. Use DBSCAN's slide-sized visual teaching, keyboard navigation, language/theme/fullscreen controls—not its title-first academic cover. Open with the real ML workflow. Light slate canvas, ink/navy typography, blue data, violet CV/preprocessing, amber review/uncertainty, green winner/holdout, red failure. Shared CSS variables support a dark console theme. No glass/glow/gradient text/emojis or decorative motion.

## Execution checklist

- [ ] Extract current request helper without changing behavior. Add Node HTTP-server tests for empty 404/500, HTML responses, malformed JSON, API validation detail, valid JSON, and offline fetch. Verify failing cases, then repair parsing/error messages.
- [ ] Make Vite dev/preview use one environment-configurable proxy. Add a local launcher anchored to this checkout with Uvicorn reload, strict ports and API readiness checks; never silently talk to an old backend.
- [ ] Rework the dashboard into a bilingual, theme-aware console: upload, editable reason/confidence review, one explicit Run, live model progress, winner-only holdout and separate leaderboard/artifacts. Clear stale file decisions and prevent duplicate starts. Verify real diabetes CSV through the browser.
- [ ] Build a static workflow-first deck: workflow, task map, train/holdout boundary, fold-local processing, rules vs CV, classification geometry, regression/regularization, clustering/noise diagnostics, and limitations/provenance. Diagrams are labelled schematic; no synthetic score bars masquerading as experiments.
- [ ] Exercise slide navigation, language/theme/fullscreen controls, all slides desktop/mobile, reduced motion, and no API dependence. Capture two rounds; write a per-state critique and fix observed defects.
- [ ] Run Python suite, Node response tests, both builds, compileall, notebook execution, live API/report/plot checks, and browser upload/results/error checks. Update AUDIT/AGENTS with observed evidence and limitations. Review diff before any commit/merge into develop.
