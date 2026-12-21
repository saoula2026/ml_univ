# Agent Instructions and Progress Memory

## Project rules

1. Read the full `docs/private/brief.md` when available. It is confidential, ignored, and must never be staged or committed. Do not modify `tp01/`, `tp2/`, `TP3/`, or `tp4/`.
2. `main` is stable; `develop` is integration. Create a fresh `feature/phase-N-name` from `develop` for each approved phase. Use small Conventional Commits and `--no-ff` merges. Never commit directly to `main`/`develop`, rewrite history, force-push, or merge/tag the release to main without explicit user approval.
3. Respect the approval gates in `docs/PLAN.md`: Phase 0 ends with approval. Phase 6 starts by presenting two workflow design directions and waiting for the user's choice before completing the presentation design.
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

### Phase 0 — ready for user review

- Preservation snapshot: commit `31374ac` on `feature/preserve-connected-prototype`; merged without fast-forward into `develop` on `feature/phase-0-audit`.
- Private source brief copied unchanged to `docs/private/brief.md`; verified ignored and not staged.
- Full 679-line brief read; course notebook inventories reviewed; TP4’s k=2 silhouette vs k=3 elbow/dendrogram reasoning confirmed directly.
- Runtime audit output: `/tmp/opencode/selector-phase0/defects.json` (outside repo). Confirmed ranking and GridSearchCV best-index allegations are false for this snapshot; confirmed missing searches, silhouette-only clustering, noise-count/metric issue, weak boundary DBSCAN acceptance, partial notebook/upload and numeric-only CSV limits.
- Commands: `python -m pytest -q` → 36 passed / 1 warning; dashboard and presentation builds pass; existing Stage-A notebook `nbconvert --execute` passes. Real TP2 API profile/start/results/plots/report smoke passes; CSV-only upload without task/target is 422.
- Browser snapshots blocked because Playwright Chromium is not installed. No `docs/private/` item is tracked. All TP course folders were read-only.
- Phase artifacts: `docs/AUDIT.md` and `docs/PLAN.md`; prompt sections and all 17 brief sections have traceability entries, with grouped related prompt subsections identified in the matrix.
- Final audit docs passed `git diff --check`; private brief remains ignored and untracked; final docs are not yet committed so the user can inspect this audit branch.
- Approval gate reached. Phase 1 remains not started and requires explicit user approval of the audit and plan.

### Phase 1 and later

- Not started. Do not start implementation until the Phase 0 audit/plan has been shown and user approval is explicit.
- Phase acceptance evidence and remaining gaps must be added here and to the audit before moving branches.
