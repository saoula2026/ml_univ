# Agent Instructions and Progress Memory

## Project rules

1. Read the full `docs/private/brief.md` when available. It is confidential, ignored, and must never be staged or committed. Do not modify `tp01/`, `tp2/`, `TP3/`, or `tp4/`.
2. `main` is stable; `develop` is integration. Create a fresh `feature/phase-N-name` from `develop` for each approved phase. Use small Conventional Commits and `--no-ff` merges. Never commit directly to `main`/`develop`, rewrite history, force-push, or merge/tag the release to main without explicit user approval.
3. User override: Phase 0 is approved. Execute Phases 1–6 without intermediate approvals, one feature branch per phase, merged into develop only after its tests pass. Do not merge into main without explicit approval. Before presentation code, write one subject-specific art direction; no design-choice approval is required. Stop only for destructive actions, main integration, a conflict with the brief, or an unmet requirement that prevents proceeding.
   Re-read `docs/private/master_prompt.md` and `docs/AUDIT.md` at each phase start. Log simplest brief-consistent ambiguity resolutions in `docs/DECISIONS.md`. Never compute or expose holdout metrics for losing candidates. Close audit rows with evidence, not merely passing tests.
   Presentation: workflow first; screenshot, independent critique, fix and repeat before other sections. Perform at least two full-page screenshot/fix rounds at desktop and mobile sizes, checking RTL, mixed-script text and chart labels. Ban emojis, gradient text, glow, glassmorphism, decorative blobs/particles, identical icon-card rows, ubiquitous fade-ins, marketing claims, and unsupported numbers.
4. Correctness outranks feature count or decoration. A candidate's test/holdout outcomes must not select it. Learned meta-models, deep learning, and anomaly detection are out of scope.
5. Use only algorithms evidenced in course materials. Record the source notebook/section when changing the approved list.
6. No uploaded data, credentials, environments, build caches, or `node_modules` in commits. Run `git diff --check` and inspect staged paths before committing.
7. Do not claim notebook execution, screenshots, test success, or a model recommendation without recorded evidence. Maintain `docs/AUDIT.md` and this progress section as phases advance.

## Commands

From repository root:

```bash
cd ML-Project-Selector
python -m pytest -q
python -m compileall -q src tests scripts
npm --prefix src/dashboard run build
npm --prefix presentation run build
jupyter nbconvert --to notebook --execute notebooks/01_profiling_eda.ipynb --output /tmp/opencode/01_profiling_eda.executed.ipynb
```

Run `jupyter nbconvert --execute` on **all six** notebooks for release acceptance. Keep executed notebook outputs in the repository only for the approved six deliverables, not for existing course notebooks. For API integration use `fastapi.testclient.TestClient` with a temp SQLite path and upload directory; for a live run start Uvicorn on a non-conflicting local port. For UI acceptance capture every app section/state at 1920×1080 and 390×844 and write a critique against each screenshot.

## Progress memory

### Phase 0 — approved and merged

- Preservation snapshot: commit `31374ac` on `feature/preserve-connected-prototype`; merged without fast-forward into `develop` on `feature/phase-0-audit`.
- Private source brief copied unchanged to `docs/private/brief.md`; verified ignored and not staged.
- Full 679-line brief read; course notebook inventories reviewed; TP4’s k=2 silhouette vs k=3 elbow/dendrogram reasoning confirmed directly.
- Runtime audit output: `/tmp/opencode/selector-phase0/defects.json` (outside repo). Confirmed ranking and GridSearchCV best-index allegations are false for this snapshot; confirmed missing searches, silhouette-only clustering, noise-count/metric issue, weak boundary DBSCAN acceptance, partial notebook/upload and numeric-only CSV limits.
- Commands: `python -m pytest -q` → 36 passed / 1 warning; dashboard and presentation builds pass; existing Stage-A notebook `nbconvert --execute` passes. Real TP2 API profile/start/results/plots/report smoke passes; CSV-only upload without task/target is 422.
- Browser snapshots blocked because Playwright Chromium is not installed. No `docs/private/` item is tracked. All TP course folders were read-only.
- Phase artifacts: `docs/AUDIT.md` and `docs/PLAN.md`; prompt sections and all 17 brief sections have traceability entries, with grouped related prompt subsections identified in the matrix.
- Audit committed as `3c05df7` and merged into develop with `--no-ff`. Private brief remains ignored and untracked.
- User approved Phases 1–6 end to end and removed intermediate/design approval gates.

### Phases 1–5 — integrated into develop

- Phase 1 commit `42c9316` was merged with `--no-ff`: candidate CV records are produced without holdout metrics; one selected winner is confirmed on holdout. Mixed numeric/categorical pipelines and compact supervised search spaces were added. Targeted verification at that phase: 19 passed.
- Phase 2 commit `3e01098` was merged with `--no-ff`: DBSCAN noise is excluded from cluster count/internal metrics, k-distance-derived eps candidates and dimension-aware `min_samples` are used, and weak/noise cases have quality gates. Phase verification: 20 passed.
- Phase 3 commit `8000343` was merged with `--no-ff`: rules-only recommendations include three candidates, rule IDs and readable reasons. No learned selector or generalization claim. Selector verification: 11 passed with smoke tests.
- Phase 4 commit `f458789` was merged with `--no-ff`: six Arabic/English-term package notebooks. Fresh `jupyter nbconvert --execute` runs for all six succeeded on 2026-12-21; retained execution outputs live outside the repository at `/tmp/opencode/notebook-final/`.
- Phase 5 commit `152af3a` was merged with `--no-ff`: CSV inspection API and automatic task/target/exclusion suggestions; low-confidence clarification; dashboard inspect→run flow. Current API integration tests prove upload without supplied task/target and ambiguous-target clarification. Heuristic inference is not a generalized selector and can be wrong.
- Final tree verification on 2026-12-21: `PYTHONPATH=src pytest -q` → **46 passed**, 114 warnings; dashboard and presentation `npm run build` passed; `python -m compileall -q src tests scripts` passed; all six notebooks executed successfully to `/tmp/opencode/notebook-final-final/`; local dashboard, presentation and API docs each returned HTTP 200. Warnings are documented in `docs/AUDIT.md`.

### Phase 6 — current feature branch, not yet integrated

- Current branch is `feature/phase-6-presentation`. Presentation changes and screenshot captures are uncommitted; no merge/push/main integration has occurred.
- Art direction: warm ivory, ink-blue Arabic-first RTL typography with semantic blue/violet/amber/green/red; workflow-first, static evidence diagram; no unsupported metrics. Workflow begins with upload/profile/shortlist/CV/winner holdout.
- Full-page screenshots captured at 1920×1080 and 390×844 for two rounds in `docs/screenshots/presentation-*-full-round{1,2}.png`. Round 1 critique: desktop step labels cramped and mobile title wrapped to three lines; round 2 changed column sizing/line wrapping. Round 2 full-page images show a two-line mobile headline and readable step labels. The final captured page uses no chart axis; its workflow illustration is explicitly marked as non-measured protocol content.
- Dashboard landing state captured at both sizes for two rounds; it remains English-first and other states were not captured. Remaining visual gaps: presentation lacks course-algorithm SVG illustrations and generated measured result plots with experiment provenance. Do not label Phase 6 fully meeting the original visual brief.
- Master prompt provenance remains unresolved: `docs/private/master_prompt.md` is absent. Do not fabricate it. User-approved phase execution is based on the available private brief/checkpoint and explicit user override.
- Latest source edits include bounded CSV inference parsing and regression tests. `docs/AUDIT.md` records phase-level evidence and remaining weaknesses. Before integrating, inspect staged paths and `git diff --check`; Phase 6 may merge into `develop` only. Main merge and push remain prohibited without user approval.
