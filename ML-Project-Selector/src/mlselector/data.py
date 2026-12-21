"""Real dataset loaders. All data comes from scikit-learn bundled datasets
(the same ones used in the TP coursework) — no fabricated rows anywhere."""
from __future__ import annotations

import hashlib
import numpy as np
from sklearn.datasets import (
    load_breast_cancer, load_iris, load_diabetes, load_wine,
)

DATASETS: dict[str, dict] = {
    "breast_cancer": {"loader": load_breast_cancer, "task": "classification",
                      "label": "Breast Cancer Wisconsin (binary)"},
    "iris_clf":      {"loader": load_iris, "task": "classification",
                      "label": "Fisher Iris (3-class)"},
    "diabetes":      {"loader": load_diabetes, "task": "regression",
                      "label": "Diabetes clinical (regression)"},
    "iris_clust":    {"loader": load_iris, "task": "clustering",
                     "label": "Fisher Iris (clustering)"},
    "wine_clust":    {"loader": load_wine, "task": "clustering",
                      "label": "Wine (clustering)"},
}


def fingerprint(X: np.ndarray, y: np.ndarray | None) -> str:
    h = hashlib.sha256()
    h.update(np.ascontiguousarray(X, dtype=np.float64).tobytes())
    if y is not None:
        h.update(np.ascontiguousarray(y).tobytes())
    return h.hexdigest()[:16]


def load_dataset(key: str) -> dict:
    if key not in DATASETS:
        raise KeyError(f"Unknown dataset '{key}'. Known: {sorted(DATASETS)}")
    cfg = DATASETS[key]
    bunch = cfg["loader"]()
    X = np.asarray(bunch.data, dtype=float)
    y = np.asarray(bunch.target)
    task = cfg["task"]
    return {
        "key": key,
        "label": cfg["label"],
        "task": task,
        "X": X,
        "y": None if task == "clustering" else y,
        "y_labels": y,  # ground truth kept ONLY for provenance counts, never for fitting/selection
        "feature_names": list(bunch.feature_names),
        "target_name": getattr(bunch, "target_names", None),
        "fingerprint": fingerprint(X, None if task == "clustering" else y),
        "n_samples": int(X.shape[0]),
        "n_features": int(X.shape[1]),
    }
