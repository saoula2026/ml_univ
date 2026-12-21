"""Generated per-dataset experiment reports (brief §11).

These files are OUTPUTS produced from validated records — never hand-edited
numbers. Regenerate with: python scripts/run_experiments.py
"""
from __future__ import annotations

from pathlib import Path


def _f(v, digits=4):
    if v is None:
        return "—"
    return f"{v:.{digits}f}" if isinstance(v, float) else str(v)


def dataset_report(records: list[dict], profile: dict, export: dict) -> str:
    ok = [r for r in records if r["status"] == "ok"]
    task = records[0]["task"] if records else "?"
    primary = records[0]["validation"]["primary_metric"] if records else "?"
    lines = [
        f"# Experiment Report — {records[0]['dataset_label'] if records else ''}",
        "",
        f"- Task: **{task}** · Primary metric: **{primary}** "
        f"({'lower is better' if task == 'regression' else 'higher is better'})",
        f"- Dataset: {profile['n_samples']} samples × {profile['n_features']} features · "
        f"fingerprint `{records[0]['dataset']['fingerprint_sha256_16'] if records else '—'}`",
        f"- Missing rate: {profile['missing_rate']:.4f} · duplicate rows: {profile['duplicate_rows']} · "
        f"constant features: {profile['constant_features'] or 'none'}",
        f"- Generated: {export['generated_at']} · environment: "
        f"Python {export['environment']['python']}, scikit-learn {export['environment']['scikit_learn']}",
        "",
        "## Profiling warnings",
    ]
    lines += [f"- {w}" for w in profile.get("warnings", [])] or ["- none"]
    if "classification" in profile:
        c = profile["classification"]
        lines += ["", f"## Classification profile", "",
                  f"- Classes: {c['class_counts']} · imbalance ratio (max/min): "
                  f"{c['imbalance_ratio_max_min']:.2f} · 5-fold stratification feasible: "
                  f"{c['stratification_feasible_5fold']}"]
    if "regression" in profile:
        t = profile["regression"]["target"]
        lines += ["", "## Regression target profile", "",
                  f"- range [{t['min']:.2f}, {t['max']:.2f}] · mean {t['mean']:.2f} · "
                  f"std {t['std']:.2f} · skew {t['skew']:.3f} · |z|>3 outliers: {t['n_extreme_abs_z_gt_3']}"]
    lines += ["", "## Validation protocol", "",
              f"- {records[0]['validation']['strategy']}" if records else "-",
              "- Hyperparameters selected by MEAN cross-validation score (never best fold); "
              "holdout evaluated once after selection (brief §9).",
              "- Preprocessing fitted inside each training fold only (no leakage).",
              "",
              "## Results (ranked by primary metric; failed runs show no score)",
              "",
              "| # | Model | Primary (holdout) | CV mean ± std | Search space | Fit+search (s) |",
              "|---|---|---|---|---|---|"]
    for r in records:
        cv = r.get("cv_primary") or {}
        cv_txt = f"{_f(cv.get('mean'))} ± {_f(cv.get('std'))}" if cv else "n/a (clustering)"
        search = "; ".join(f"{k}∈{v}" for k, v in (r.get("search_space") or {}).items()) or "defaults (no grid)"
        lines.append(
            f"| {r.get('rank', '—')} | {r['model']['label']} | "
            f"{_f(r.get('primary_score')) if r['status'] == 'ok' else 'FAILED'} | {cv_txt} | "
            f"{search} | {_f((r.get('execution') or {}).get('search_and_fit_seconds', (r.get('execution') or {}).get('fit_seconds')))} |")
    top3 = [r for r in records if r.get("rank") in (1, 2, 3)]
    lines += ["", "## Top-3 candidates and reasons", ""]
    for r in top3:
        tie = " (≈ practically tied with the best — no decisive winner claimed)" if r.get("tied_with_best") else ""
        lines.append(f"- **#{r['rank']} {r['model']['label']}** — {primary}={_f(r.get('primary_score'))}, "
                     f"params={r['model']['hyperparameters']}{tie}. "
                     f"Limitations: {(r.get('model_meta') or {}).get('limitations', '—')}")
    lines += ["", "## Limitations", "",
              "- This is a governed benchmark of course algorithms, not a meta-learning system (brief §2).",
              "- Clustering: internal indices disagree in what they reward; silhouette is not universal truth (brief §10).",
              "- Small bundled datasets: rankings may not transfer to other data distributions.",
              "", "## Reproducibility", "",
              f"- Seed: {records[0]['random_seed'] if records else 42} · "
              "regenerate everything with `python scripts/run_experiments.py`.",
              f"- Experiment IDs: {', '.join(r['experiment_id'] for r in records)}",
              ""]
    return "\n".join(lines)


def write_reports(export: dict, out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    by_dataset: dict[str, list[dict]] = {}
    for r in export["records"]:
        by_dataset.setdefault(r["dataset_key"], []).append(r)
    written = []
    for key, recs in by_dataset.items():
        path = out_dir / f"{key}.md"
        path.write_text(dataset_report(recs, export["profiles"].get(key, {}), export))
        written.append(path)
    return written
