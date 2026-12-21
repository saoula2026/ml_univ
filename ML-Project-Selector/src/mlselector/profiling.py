"""Dataset validation + profiling (brief §5/§6).

Profiling provides EVIDENCE and WARNINGS before any algorithm is chosen.
It never declares a whole dataset "anomalous" (§6) and never uses labels
for clustering selection. All values are computed from the actual data.
"""
from __future__ import annotations

import numpy as np
from scipy import stats


def _skew(x: np.ndarray) -> float:
    return float(stats.skew(x, nan_policy="omit")) if len(x) > 2 else 0.0


def profile_dataset(ds: dict) -> dict:
    X = np.asarray(ds["X"], dtype=float)
    names = ds["feature_names"]
    n_samples, n_features = X.shape
    missing_per_feature = np.isnan(X).sum(axis=0)
    stds = np.nanstd(X, axis=0)
    seen: dict[bytes, int] = {}
    for row in X:
        seen[np.ascontiguousarray(row).tobytes()] = seen.get(np.ascontiguousarray(row).tobytes(), 0) + 1
    duplicate_rows = int(sum(c - 1 for c in seen.values() if c > 1))
    constant_features = [names[i] for i in range(n_features) if stds[i] == 0 or len(np.unique(X[~np.isnan(X[:, i]), i])) <= 1]

    # Strongest feature-feature correlations (evidence only; correlation is
    # not proof of a linear relationship — brief §6).
    top_pairs = []
    if n_features > 1 and n_samples > 3:
        with np.errstate(invalid="ignore", divide="ignore"):
            corr = np.corrcoef(np.nan_to_num(X).T)
        pairs = [(abs(float(corr[i, j])), names[i], names[j], float(corr[i, j]))
                 for i in range(n_features) for j in range(i + 1, n_features)
                 if np.isfinite(corr[i, j])]
        pairs.sort(reverse=True)
        top_pairs = [{"a": a, "b": b, "r": round(r, 4)} for _, a, b, r in pairs[:5]]

    profile: dict = {
        "dataset_key": ds["key"],
        "task": ds["task"],
        "n_samples": int(n_samples),
        "n_features": int(n_features),
        "feature_names": names,
        "all_numeric": True,  # uploads currently reject categorical features
        "feature_kinds": {name: "numeric" for name in names},
        "missing_total": int(missing_per_feature.sum()),
        "missing_rate": float(missing_per_feature.sum() / X.size),
        "missing_per_feature": {names[i]: int(missing_per_feature[i]) for i in range(n_features)},
        "missing_rate_per_feature": {names[i]: float(missing_per_feature[i] / n_samples)
                                     for i in range(n_features)},
        "unique_values_per_feature": {names[i]: int(len(np.unique(X[~np.isnan(X[:, i]), i])))
                                      for i in range(n_features)},
        "duplicate_rows": duplicate_rows,
        "constant_features": constant_features,
        "feature_stats": [
            {"name": names[i], "mean": float(np.nanmean(X[:, i])),
             "std": float(stds[i]), "min": float(np.nanmin(X[:, i])),
             "max": float(np.nanmax(X[:, i])), "skew": _skew(X[:, i])}
            for i in range(n_features)],
        "scale_disparity_std_ratio": float(stds.max() / stds.min()) if stds.min() > 0 else None,
        "top_feature_correlations": top_pairs,
        "warnings": [],
    }
    if profile["missing_total"] == 0:
        profile["warnings"].append("No missing values in this bundled dataset; median imputation is a no-op safeguard.")
    if constant_features:
        profile["warnings"].append(f"Constant features detected: {constant_features} — they carry no signal.")
    ratio = profile["scale_disparity_std_ratio"]
    if ratio and ratio > 10:
        profile["warnings"].append(
            f"Feature scales differ by up to {ratio:.1f}x in std — scaling inside the pipeline is important "
            "for distance/gradient/regularized models and irrelevant for trees (brief §7).")

    y = ds["y"]
    if ds["task"] == "classification" and y is not None:
        vals, counts = np.unique(y, return_counts=True)
        profile["classification"] = {
            "n_classes": int(len(vals)),
            "class_counts": {str(int(v)): int(c) for v, c in zip(vals, counts)},
            "imbalance_ratio_max_min": float(counts.max() / counts.min()),
            "stratification_feasible_5fold": bool(counts.min() >= 5),
        }
        if counts.min() < 5:
            profile["warnings"].append("Smallest class has <5 samples: 5-fold stratification may be infeasible.")
    elif ds["task"] == "regression" and y is not None:
        yf = np.asarray(y, dtype=float)
        z = np.abs(stats.zscore(yf)) if yf.std() > 0 else np.zeros_like(yf)
        corrs = [(names[i], float(np.corrcoef(X[:, i], yf)[0, 1])) for i in range(n_features)]
        corrs = [(n, r) for n, r in corrs if np.isfinite(r)]
        corrs.sort(key=lambda t: -abs(t[1]))
        profile["regression"] = {
            "target": {"min": float(yf.min()), "max": float(yf.max()),
                       "mean": float(yf.mean()), "std": float(yf.std()),
                       "skew": _skew(yf),
                       "n_extreme_abs_z_gt_3": int((z > 3).sum())},
            "top_feature_target_correlations": [{"feature": n, "r": round(r, 4)} for n, r in corrs[:3]],
        }
        if abs(profile["regression"]["target"]["skew"]) > 1:
            profile["warnings"].append("Target distribution is notably skewed (|skew|>1); RMSE will be sensitive to large errors.")
    elif ds["task"] == "clustering" and ds.get("y_labels") is not None:
        profile["clustering"] = {
            "known_ground_truth_classes_not_used_for_selection": int(len(np.unique(ds["y_labels"]))),
            "note": "Ground-truth labels exist for these bundled datasets but are NOT used to select "
                    "clusters/parameters; evaluation uses internal indices only (brief §10).",
        }
    elif ds["task"] == "clustering":
        profile["clustering"] = {
            "known_ground_truth_classes_not_used_for_selection": None,
            "note": "No ground-truth labels supplied; clustering selection must use internal evidence only.",
        }
    return profile


def compact_meta(profile: dict) -> dict:
    """Flat, meta-dataset-ready summary embedded in every record (brief §14:
    missing_rate etc.), so records can later join into a meta-dataset."""
    meta = {
        "n_samples": profile["n_samples"],
        "n_features": profile["n_features"],
        "missing_rate": profile["missing_rate"],
        "duplicate_rows": profile["duplicate_rows"],
        "n_constant_features": len(profile["constant_features"]),
        "scale_disparity_std_ratio": profile["scale_disparity_std_ratio"],
    }
    if "classification" in profile:
        c = profile["classification"]
        meta.update({"n_classes": c["n_classes"],
                     "imbalance_ratio": c["imbalance_ratio_max_min"]})
    if "regression" in profile:
        meta.update({"target_skew": profile["regression"]["target"]["skew"],
                     "target_std": profile["regression"]["target"]["std"]})
    if "clustering" in profile:
        meta["known_classes_unused"] = profile["clustering"]["known_ground_truth_classes_not_used_for_selection"]
    return meta
