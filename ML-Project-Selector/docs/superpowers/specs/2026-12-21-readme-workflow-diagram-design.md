# README Workflow Diagram Design

## Goal

Add a compact, rendered workflow diagram to `README.md` so readers can see the real CSV-to-evidence path before reading the detailed setup.

## Scope and claims

The diagram will show: CSV upload → inspection/profile and inferred decisions → user review/edit → explicit benchmark start → supervised training-only CV ranking → one selected-winner holdout confirmation → results, plots, and report. It will distinguish clustering's internal silhouette evidence from supervised holdout evaluation in the final evidence node or its caption. It will not imply a trained meta-learning selector or expose losing-candidate holdout metrics.

## Implementation and verification

Use GitHub-compatible Mermaid in the existing README, without adding a repository dependency or generated image. Verify each node against the dashboard and API/job orchestration, run a local smoke flow against the current checkout using a bundled CSV and ignored runtime paths, check the README diff, and rerun relevant tests before pushing the feature branch. Do not touch course folders or commit generated runtime data.
