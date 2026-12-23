import json
from pathlib import Path

import numpy as np
import pandas as pd

from mlselector.meta_features import META_FEATURE_NAMES
from mlselector.meta_model import (
    evaluate_selector, fit_bundle, load_bundle, load_examples,
    recommend_algorithms, save_bundle,
)


def _examples(tmp_path: Path, n_clf=6, n_reg=5):
    rng = np.random.default_rng(0)
    rows = []
    clf_algos = ["logistic_regression", "random_forest", "knn"]
    reg_algos = ["ridge", "lasso", "poly_ridge"]
    for i in range(n_clf):
        scores = {a: float(0.6 + rng.random() * 0.3) for a in clf_algos}
        best = max(scores, key=scores.get)
        feats = {k: float(rng.normal()) for k in META_FEATURE_NAMES}
        rows.append({
            "dataset_id": 100 + i, "dataset_name": f"clf{i}",
            "task": "classification", "target": "target",
            "features": feats,
            "label": {"best_model": best, "best_score": scores[best],
                      "primary_metric": "f1_macro", "tied_with_best": [],
                      "ranking": [{"model": a, "status": "ok", "f1_macro": s}
                                  for a, s in scores.items()],
                      "cv_folds": 3},
        })
    for i in range(n_reg):
        scores = {a: float(1.0 + rng.random() * 3.0) for a in reg_algos}
        best = min(scores, key=scores.get)
        feats = {k: float(rng.normal()) for k in META_FEATURE_NAMES}
        rows.append({
            "dataset_id": 200 + i, "dataset_name": f"reg{i}",
            "task": "regression", "target": "y",
            "features": feats,
            "label": {"best_model": best, "best_score": scores[best],
                      "primary_metric": "rmse", "tied_with_best": [],
                      "ranking": [{"model": a, "status": "ok", "rmse": s}
                                  for a, s in scores.items()],
                      "cv_folds": 3},
        })
    p = tmp_path / "examples.json"
    p.write_text(json.dumps(rows))
    return p


def test_grouped_evaluation_uses_each_dataset_once(tmp_path):
    p = _examples(tmp_path)
    rows, _ = load_examples(p)
    ev = evaluate_selector(rows)
    for task in ("classification", "regression"):
        ds = [r["dataset_id"] for r in ev["algorithm_choice"][task]["per_dataset"]]
        assert len(ds) == len(set(ds))
    assert ev["task_detection"]["n_datasets"] == len(rows)
    assert 0.0 <= ev["task_detection"]["accuracy"] <= 1.0
    tboot = ev["task_detection"]["bootstrap"]
    assert tboot["n_resamples"] == 2000
    assert tboot["confidence"] == 0.95
    acc_ci = tboot["metrics"]["accuracy"]
    assert acc_ci["low"] <= acc_ci["estimate"] <= acc_ci["high"]
    for task in ("classification", "regression"):
        ev_task = ev["algorithm_choice"][task]
        boot = ev_task["bootstrap"]
        assert boot["n_resamples"] == 2000
        for metric in ("top1_accuracy", "top3_accuracy", "mean_normalized_regret"):
            ci = boot["metrics"][metric]
            assert ci["low"] <= ci["estimate"] <= ci["high"]


def test_bundle_roundtrip_and_recommendation(tmp_path):
    p = _examples(tmp_path)
    rows, _ = load_examples(p)
    ev = evaluate_selector(rows)
    bundle = fit_bundle(rows, evaluation=ev)
    path = tmp_path / "model.joblib"
    save_bundle(bundle, path)
    loaded = load_bundle(path)
    feats = {k: 0.0 for k in META_FEATURE_NAMES}
    rec = recommend_algorithms(loaded, feats, "classification")
    assert rec["shortlist"]
    assert rec["source"] in ("learned", "baseline")
    assert loaded["model_version"]
