"""Evidence-gated dataset-level algorithm selection primitives.

This module deliberately does not fit a selector until a sufficiently broad
meta-dataset exists. Its split helper groups all records from a dataset.
"""
from __future__ import annotations

from collections import defaultdict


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
    return {
        **readiness,
        "task": profile.get("task"),
        "recommendations": [],
        "reason": readiness["reason"] if readiness["status"] == "insufficient_evidence" else
                  "Grouped model evaluation is required before exposing recommendations.",
        "status": "insufficient_evidence" if readiness["status"] == "insufficient_evidence" else "evaluation_required",
    }
