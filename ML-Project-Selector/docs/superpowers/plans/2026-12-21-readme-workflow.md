# README Workflow Diagram Implementation Plan

> **For agentic workers:** Use this plan task-by-task; the user approved the workflow content and requested an end-to-end local run before push.

**Goal:** Add an accurate Mermaid workflow diagram to the project README and verify it against a real local dashboard/API run.

**Architecture:** Keep the diagram in GitHub-rendered Mermaid directly in `README.md`, with no new runtime or rendering dependency. The flow must distinguish supervised training-CV selection and winner-only holdout confirmation from clustering's internal silhouette evidence.

**Tech Stack:** Markdown, Mermaid, FastAPI, React/Vite, Playwright Chromium, bundled TP2 diabetes CSV.

## Global Constraints

- Never claim a trained meta-learning selector or generalization evidence.
- Do not compute or expose losing-candidate holdout metrics.
- Do not modify course folders or commit runtime data, uploads, credentials, build caches, or `node_modules`.
- Run local workflow and relevant tests before committing or pushing.

---

### Task 1: Add the README workflow diagram

**Files:**
- Modify: `ML-Project-Selector/README.md`
- Test: local visual render and README content review

- [x] Add Mermaid flow: CSV upload → inspect/profile and infer decisions → user review/edit → explicit benchmark start → supervised training-only CV ranking → confirm selected winner once on holdout → results/plots/report.
- [x] Label clustering separately as internal silhouette evidence, without holdout claims.
- [x] Keep the caption concise and note that rules suggest, CV selects, holdout confirms; the system is not a trained meta-selector.
- [x] Render the exact Mermaid block in a local browser and inspect mobile/desktop sizing; shorten labels after the first review. This checks the diagram, not a complete GitHub README rendering.

### Task 2: Verify local workflow and push

**Files:**
- Modify: `ML-Project-Selector/AGENTS.md` with current run evidence only

- [x] Run dashboard/API from this checkout with ignored runtime paths and the tracked diabetes CSV.
- [x] Verify upload → inspect → review → explicit run → successful results, plots, and report; confirm only one supervised record contains holdout metrics.
- [x] Run Python tests, frontend builds, dashboard request/deployment tests, and browser acceptance.
- [ ] Run `git diff --check`, inspect staged paths, commit the README and evidence, then push the existing feature branch without merging.
