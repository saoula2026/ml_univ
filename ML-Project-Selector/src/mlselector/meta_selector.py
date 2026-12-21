"""Evidence-gated dataset-level algorithm selection primitives.

This module deliberately does not fit a selector until a sufficiently broad
meta-dataset exists. Its split helper groups all records from a dataset.
"""
from __future__ import annotations

from collections import defaultdict

RULES_VERSION = "rules-v1"

RULES = [
    {"id": "small_sample", "condition": "n_samples < 200",
     "favored_algorithms": ["logistic_regression", "knn", "ridge"],
     "reason": "Small samples favor regularized or distance-based models over deep trees."},
    {"id": "wide_table", "condition": "n_features > n_samples / 5",
     "favored_algorithms": ["ridge", "lasso", "linear_svm"],
     "reason": "Regularization helps when the feature count is large relative to rows."},
    {"id": "imbalanced_classes", "condition": "class_imbalance_ratio > 3",
     "favored_algorithms": ["logistic_regression", "linear_svm", "random_forest"],
     "reason": "These candidates expose class-aware macro metrics and robust boundaries."},
    {"id": "default", "condition": "otherwise",
     "favored_algorithms": ["logistic_regression", "random_forest", "rbf_svm"],
     "reason": "A compact, diverse baseline covers linear, tree and nonlinear boundaries."},
]


def _rule_matches(rule: dict, profile: dict) -> bool:
    if rule["id"] == "small_sample":
        return profile.get("n_samples", 0) < 200
    if rule["id"] == "wide_table":
        return profile.get("n_features", 0) > profile.get("n_samples", 0) / 5
    if rule["id"] == "imbalanced_classes":
        counts = list((profile.get("classification") or {}).get("class_counts", {}).values())
        return bool(counts) and max(counts) / max(1, min(counts)) > 3
    return True


def selector_readiness(records: list[dict], minimum_datasets: int = 10) -> dict:
    eligible = [r for r in records if r.get("status") == "ok" and r.get("primary_score") is not None]
    keys = {r.get("dataset_key") for r in eligible if r.get("dataset_key")}
    ready = len(keys) >= minimum_datasets
    return {
        "status": "exploratory_ready" if ready else "insufficient_evidence",
        "distinct_datasets": len(keys),
        "minimum_datasets": minimum_datasets,
        "validation": "grouped_by_dataset",
        "reason": "Sufficient distinct datasets for exploratory grouped evaluation." if ready else
                  f"Need at least {minimum_datasets} distinct datasets; found {len(keys)}.",
    }


def grouped_dataset_splits(dataset_keys: list[str], n_splits: int) -> list[tuple[list[int], list[int]]]:
    """Create deterministic round-robin test folds with groups kept intact."""
    groups: dict[str, list[int]] = defaultdict(list)
    for index, key in enumerate(dataset_keys):
        groups[str(key)].append(index)
    unique = sorted(groups)
    if n_splits < 2 or len(unique) < n_splits:
        raise ValueError("n_splits must be at least 2 and no greater than distinct dataset count")
    folds: list[tuple[list[int], list[int]]] = []
    for fold in range(n_splits):
        test_keys = set(unique[fold::n_splits])
        test = [i for key in unique if key in test_keys for i in groups[key]]
        train = [i for key in unique if key not in test_keys for i in groups[key]]
        folds.append((train, test))
    return folds


def recommend(profile: dict, records: list[dict], minimum_datasets: int = 10) -> dict:
    readiness = selector_readiness(records, minimum_datasets)
    task = profile.get("task")
    candidates = {
        "classification": {"logistic_regression", "knn", "linear_svm", "rbf_svm", "random_forest"},
        "regression": {"multiple_linear", "ridge", "lasso"},
        "clustering": {"kmeans", "agglomerative", "dbscan"},
    }.get(task, set())
    chosen = next(rule for rule in RULES if _rule_matches(rule, profile))
    recommendations = [{"algorithm": key, "reason": chosen["reason"], "rule_id": chosen["id"]}
                       for key in chosen["favored_algorithms"] if key in candidates][:3]
    while len(recommendations) < 3:
        for key in sorted(candidates):
            if key not in {r["algorithm"] for r in recommendations}:
                recommendations.append({"algorithm": key, "reason": "Course-approved coverage candidate.",
                                        "rule_id": "coverage"})
                if len(recommendations) == 3:
                    break
    return {
        **readiness,
        "task": task,
        "rules_version": RULES_VERSION,
        "recommendations": recommendations,
        "reason": "Transparent rules provide a shortlist; CV evaluation still chooses the winner.",
        "status": "rules_shortlist",
    }
