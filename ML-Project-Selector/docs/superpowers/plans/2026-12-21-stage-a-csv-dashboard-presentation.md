# Stage-A CSV Dashboard and Academic Presentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the Stage-A CSV → profile → course-model benchmark → plots/report workflow as a React dashboard backed by FastAPI, and provide a separate interactive academic React presentation.

**Architecture:** Keep profiling, model pipelines, evaluation, ranking and reporting in the Python engine. FastAPI validates CSV uploads, creates asynchronous jobs and exposes results from SQLite-backed persisted artifacts. The operational React dashboard lives under `src` (use a distinct frontend folder there); `presentation/` remains a separate talk-only app. A Jupyter notebook demonstrates the reusable workflow.

**Tech Stack:** Existing Python/NumPy/pandas/scikit-learn, FastAPI/Uvicorn, SQLite; React/TypeScript/Vite; Jupyter notebook.

## Global Constraints
- Follow `intelligent_ml_algorithm_selector_project_brief.md`: course-only models, no anomaly detection, model-specific preprocessing, CV on training only and one locked holdout.
- No learned meta-selector claims; Stage B is future research across datasets.
- CSV upload belongs in the dashboard under `src`, never the presentation deck.
- No fabricated metrics/plots. Every measured value has experiment and protocol provenance.
- Bound upload size, validate explicitly, persist reproducibility metadata, and leave unrelated coursework untouched.

---

## File Map
- `src/mlselector/data.py`: new general CSV validation/loading/fingerprinting alongside existing bundled loaders.
- `src/mlselector/profiling.py`: extend to numeric/categorical schema summaries and task evidence without weakening current behavior.
- `src/mlselector/registry.py`, `runner.py`, `export.py`, `reporting.py`: adapt only where necessary to accept validated uploaded dataset objects while preserving existing benchmark semantics.
- `src/mlselector/jobs.py`: two-phase profile-review then start, job state and single-worker background execution.
- `src/mlselector/store.py`: SQLite job/profile/experiment metadata and artifact references; upload lifecycle.
- `src/mlselector/api.py`: multipart CSV, job/profile/results/plots/report endpoints.
- `tests/test_csv_data.py`, `test_jobs.py`, `test_api.py`: new tests; preserve `test_smoke.py`.
- `src/dashboard/`: operational React/Vite application, not `presentation/`.
- `presentation/src/`: academic slide content/components/transitions/plots only; remove API connection and forms.
- `notebooks/ML_Project_Selector_Stage_A.ipynb`: concise demonstration notebook calling Python package APIs.
- `README.md`, `.env.example`, root `.gitignore`: explain independent dashboard/presentation/notebook run and local data lifecycle.

## Task 1: CSV Dataset Validation and Profile
**Files:** `src/mlselector/data.py`, `profiling.py`, `tests/test_csv_data.py`.
**Interfaces:** `load_csv_dataset(path_or_file, *, task, target, exclude_columns=()) -> dict`; return stable key/fingerprint, X/y, feature names/types and validation metadata.
- [ ] Test valid classification/regression/clustering CSV, missing/duplicate headers, empty CSV, malformed encoding, target missing, target leakage exclusion, unsupported mixed types, nonnumeric target, NaN/infinity, row/column limits, deterministic fingerprint.
- [ ] Run targeted tests and verify expected failures.
- [ ] Implement strict parser; preserve categorical columns for supported encoders or return explicit unsupported-feature errors (never silently drop/coerce columns).
- [ ] Add profile tests for numeric/categorical counts, missingness, duplicates, cardinality, class balance, target distribution and warnings.
- [ ] Run new and existing tests.

## Task 2: Reusable Engine for Uploaded Data
**Files:** `runner.py`, `registry.py`, `export.py`, existing tests and new engine tests.
- [ ] Add regression tests showing uploaded feature names and target values flow into the same course-approved pipelines and record schema.
- [ ] Verify leakage by asserting all imputers/scalers/encoders are inside CV pipelines and never fit to full data before split.
- [ ] Preserve task-specific candidate registry, metric choice, mean-CV selection, variability, single locked holdout and backend ranking/tie semantics.
- [ ] Reject infeasible stratified folds or expose a validated, explicit protocol choice; no hidden fallback.
- [ ] Run full Python suite and compare bundled experiment behavior/schema with baseline.

## Task 3: Persistent Asynchronous Job Lifecycle
**Files:** `src/mlselector/jobs.py`, `store.py`, `tests/test_jobs.py`, `tests/test_store.py`.
**Interfaces:** statuses `queued | running | succeeded | failed | cancelled`; `create_job`, `get_job`, `run_job`, `cancel_job`, `list_jobs`; persist fingerprint/options/timestamps/progress/failure/artifact refs.
- [ ] Test legal state transitions, duplicate start prevention, failure reason persistence, restart visibility, deletion policy, and per-job artifact isolation.
- [ ] Add SQLite migration and use bounded thread/background execution suitable for local single-user university workflow.
- [ ] Persist uploaded file under configurable ignored runtime storage; enforce configured bytes limit; never trust supplied filename as disk path.
- [ ] Run job/store tests.

## Task 4: FastAPI CSV and Result Endpoints
**Files:** `api.py`, `tests/test_api.py`, `requirements.txt`, `.env.example`.
- [ ] Test multipart upload validation and upload cap, profile preview, async job status/progress, result payload, plot/report file delivery, invalid job IDs, failed job state and CORS.
- [ ] Implement `GET /api/health`, `POST /api/jobs`, `GET /api/jobs/{id}`, `GET /api/jobs/{id}/profile`, `/results`, `/plots`, `/report`, plus experiment history as justified.
- [ ] Upload returns job ID and status without blocking on full model search. All endpoints return typed schemas/errors and do not invent empty successful outputs.
- [ ] Run API integration tests using deterministic small CSV fixtures and run existing suite.

## Task 5: Operational Dashboard Under `src`
**Files:** create `src/dashboard/` React/Vite app, package files, typed API client, components/tests.
- [ ] Test upload form (CSV, task, target), client validations, progress/polling, error states and accessible controls.
- [ ] Implement steps: upload → profile review → choose eligible course models/options → start job → monitor → leaderboard/top three → detail/provenance → plots/report/download.
- [ ] Show dataset profile before training and clearly label CV versus holdout metrics, task metric direction and tie handling.
- [ ] Use backend rank as source of truth; do not recalculate a composite score in UI.
- [ ] Run frontend tests, typecheck and production build.

## Task 6: Project Jupyter Notebook
**Files:** create `notebooks/ML_Project_Selector_Stage_A.ipynb` and notebook instructions in README.
- [ ] Notebook demonstrates CSV load/profile, documented preprocessing rationale, one governed benchmark run, record/report/plot inspection; uses package functions rather than copying implementations.
- [ ] Execute notebook in clean kernel/environment; verify outputs are reproducible and no untracked giant artifacts are created.

## Task 7: Rebuild `presentation/` as Talk-Only Deck
**Files:** `presentation/src/App.tsx`, split `slides/` components/data, CSS, package dependencies as needed.
- [ ] Remove API fetch, dataset form and operational dashboard concepts from presentation. Verify no CSV form/endpoint client remains there.
- [ ] Structure a 10–12 slide academic narrative from the brief: title; motivation; problem definition; Stage-A workflow; dataset profiling; model-specific preprocessing; validation/metrics; actual results; focused plots/error analysis; architecture; limitations/Stage-B research; conclusion.
- [ ] Use actual `tp2` figures/result records only with dataset, split, seed, metric and source attribution; explain these are TP2 regression case-study evidence, not selector generalization results.
- [ ] Add slide transitions and progressive plot reveals, keyboard controls, progress, full-screen presentation, speaker-friendly pacing, responsive layout, EN/AR RTL, light/dark, reduced-motion and projector contrast.
- [ ] Test copy/result provenance, navigation, language, theme, reduced motion and no API dependency; build and inspect slides.

## Task 8: Local Integrated Run and Verification
- [x] Python tests (35) and both strict TypeScript production builds pass; notebook JSON and code syntax pass.
- [x] Synthetic CSV API smoke verified profile → start → results/plots/report over HTTP. A real TP2 upload in a browser was not run because the Playwright Chromium binary is unavailable.
- [x] Presentation dev server returned HTTP 200 separately; it has no API dependency and uses copied TP2 evidence assets.
- [ ] Document exact commands, URLs and stop commands; check no process was killed by a short shell timeout before claiming it is running.
- [ ] Report limitations accurately. Do not claim Stage-B selector has been implemented or validated.

## Completion Criteria
CSV profile/benchmark backend and dashboard app; review-before-start job lifecycle; presentation-only independent deck; notebook source and provenance checks; local tests/builds/synthetic API smoke passed. Live browser inspection and Jupyter execution remain environment-limited.
