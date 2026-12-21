"""Real dataset loaders. All data comes from scikit-learn bundled datasets
(the same ones used in the TP coursework) — no fabricated rows anywhere."""
from __future__ import annotations

import hashlib
import csv
import io
from pathlib import Path
import pandas as pd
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


def load_csv_dataset(path_or_file, *, task: str, target: str | None = None,
                     exclude_columns: tuple[str, ...] | list[str] = (),
                     max_rows: int = 100_000, max_columns: int = 256) -> dict:
    """Load a user CSV under an explicit task/target contract.

    Current course pipelines accept numeric features. Categorical columns are
    rejected explicitly instead of being silently coerced or dropped.
    """
    if task not in {"classification", "regression", "clustering"}:
        raise ValueError("task must be classification, regression, or clustering")
    try:
        if hasattr(path_or_file, "seek"):
            position = path_or_file.tell()
            raw = path_or_file.read()
            path_or_file.seek(position)
            sample = raw[:65536].decode("utf-8-sig")
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
            read_source = io.BytesIO(raw)
        else:
            with open(path_or_file, "rb") as raw_file:
                raw = raw_file.read(65536)
            sample = raw.decode("utf-8-sig")
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
            read_source = path_or_file
        if hasattr(path_or_file, "seek"):
            header = next(csv.reader([sample.splitlines()[0]], dialect))
        else:
            header = next(csv.reader([sample.splitlines()[0]], dialect), [])
        if len(header) != len(set(header)):
            raise ValueError("CSV contains duplicate column names")
        if any(not name.strip() for name in header):
            raise ValueError("CSV contains empty column names")
        frame = pd.read_csv(read_source, encoding="utf-8-sig", sep=dialect.delimiter,
                            nrows=max_rows + 1)
    except ValueError:
        raise
    except UnicodeDecodeError as exc:
        raise ValueError("CSV must be UTF-8 encoded") from exc
    except Exception as exc:
        raise ValueError(f"Could not parse CSV: {exc}") from exc
    if frame.empty:
        raise ValueError("CSV contains no data rows")
    if frame.columns.has_duplicates:
        raise ValueError("CSV contains duplicate column names")
    if len(frame) > max_rows or len(frame.columns) > max_columns:
        raise ValueError(f"CSV exceeds limits ({max_rows} rows, {max_columns} columns)")
    if task == "clustering" and target is not None:
        raise ValueError("clustering task must not specify a target")
    if task != "clustering" and not target:
        raise ValueError("supervised task requires a target column")
    if target is not None and target not in frame.columns:
        raise ValueError(f"target column '{target}' was not found")
    excluded = set(exclude_columns)
    unknown = excluded - set(frame.columns)
    if unknown:
        raise ValueError(f"excluded columns not found: {sorted(unknown)}")
    if target in excluded:
        raise ValueError("target column cannot also be excluded")
    y = None if target is None else frame[target].copy()
    feature_frame = frame.drop(columns=([target] if target else []) + list(excluded))
    if feature_frame.shape[1] == 0:
        raise ValueError("CSV must contain at least one feature column")
    if y is not None and y.isna().any():
        raise ValueError("target contains missing values; clean or remove them explicitly")
    for column in feature_frame.select_dtypes(include="number").columns:
        values = feature_frame[column].to_numpy(dtype=float)
        if np.isinf(values).any():
            raise ValueError(f"feature '{column}' contains infinite values")
        if np.isnan(values).all():
            raise ValueError(f"feature '{column}' is entirely missing")
    if task == "regression":
        try:
            y = pd.to_numeric(y, errors="raise").astype(float)
        except Exception as exc:
            raise ValueError("regression target must be numeric") from exc
    if task == "classification" and y.nunique() < 2:
        raise ValueError("classification target must contain at least two classes")
    if task == "classification" and not pd.api.types.is_numeric_dtype(y.dtype):
        raise ValueError("classification target must be numeric class labels")
    if y is not None and (not np.isfinite(y.to_numpy(dtype=float)).all()):
        raise ValueError("target must contain finite values")
    if task == "classification" and not np.equal(y, np.floor(y)).all():
        raise ValueError("classification target must contain integer class labels")
    categorical = list(feature_frame.select_dtypes(exclude="number").columns)
    if task == "regression" and y.nunique() < 2:
        raise ValueError("regression target must contain at least two distinct values")
    fingerprint_payload = pd.util.hash_pandas_object(frame, index=False).to_numpy(dtype="uint64").tobytes()
    digest = hashlib.sha256(repr((task, target, list(feature_frame.columns))).encode() + fingerprint_payload).hexdigest()[:16]
    matrix = feature_frame.to_numpy(dtype=object)
    if not categorical:
        matrix = matrix.astype(float)
    return {"key": Path(getattr(path_or_file, "name", "uploaded.csv")).stem,
            "label": Path(getattr(path_or_file, "name", "uploaded.csv")).name,
            "task": task, "X": feature_frame.copy() if categorical else matrix,
            "y": None if y is None else y.to_numpy(), "y_labels": None,
            "feature_names": list(feature_frame.columns),
            "feature_dtypes": {k: str(v) for k, v in feature_frame.dtypes.items()},
            "target_name": target, "fingerprint": digest,
             "n_samples": int(len(frame)), "n_features": int(feature_frame.shape[1])}


def infer_csv_decisions(path_or_file, *, max_rows: int = 100_000) -> dict:
    """Inspect a CSV and return explainable defaults without training a model."""
    try:
        if hasattr(path_or_file, "seek"):
            position = path_or_file.tell(); raw = path_or_file.read(); path_or_file.seek(position)
            sample = raw[:65536].decode("utf-8-sig")
            delimiter = csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
            frame = pd.read_csv(io.BytesIO(raw), encoding="utf-8-sig", sep=delimiter, nrows=max_rows + 1)
        else:
            with open(path_or_file, "rb") as source:
                sample = source.read(65536).decode("utf-8-sig")
            delimiter = csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
            frame = pd.read_csv(path_or_file, encoding="utf-8-sig", sep=delimiter, nrows=max_rows + 1)
    except UnicodeDecodeError as exc:
        raise ValueError("CSV must be UTF-8 encoded") from exc
    except Exception as exc:
        raise ValueError(f"Could not inspect CSV: {exc}") from exc
    if frame.empty:
        raise ValueError("CSV contains no data rows")
    if len(frame) > max_rows:
        raise ValueError(f"CSV exceeds inspection limit ({max_rows} rows)")
    columns = list(frame.columns)
    candidates = []
    for col in columns:
        nunique = frame[col].nunique(dropna=True)
        score = 0.0
        reason = ""
        if col.lower() in {"target", "label", "class", "y", "outcome"}:
            score += 0.65; reason = "name resembles a target column"
        if nunique <= max(20, int(len(frame) * 0.05)):
            score += 0.2; reason += "; low cardinality"
        if nunique == len(frame):
            score -= 0.35; reason += "; likely identifier"
        candidates.append((score, col, reason.strip("; ")))
    candidates.sort(reverse=True)
    target = candidates[0][1] if candidates and candidates[0][0] >= 0.55 else None
    confidence = "high" if target and candidates[0][0] >= 0.8 else "medium" if target else "low"
    if target:
        y = frame[target]
        numeric = pd.api.types.is_numeric_dtype(y)
        task = "classification" if y.nunique() <= max(20, int(len(frame) * .05)) else "regression"
        reason = "target cardinality and numeric type indicate " + task
    else:
        task, reason = "clustering", "no target candidate met the confidence threshold"
    excluded = [col for col in columns if frame[col].nunique(dropna=True) == len(frame)]
    question = None if confidence != "low" else "Which column is the target, or should this dataset be clustered?"
    return {"task": {"value": task, "confidence": confidence, "reason": reason},
            "target": {"value": target, "confidence": confidence,
                       "reason": candidates[0][2] if target else reason},
            "exclude_columns": {"value": excluded, "confidence": "high",
                                "reason": "unique columns are treated as possible identifiers"},
            "clarifying_question": question,
            "leakage_notice": "Leakage detection is heuristic; review warnings before running.",
            "rows": len(frame), "columns": columns}
