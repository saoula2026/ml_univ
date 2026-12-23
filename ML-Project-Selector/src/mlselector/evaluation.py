"""Shared row eligibility and fixed evaluation partition for upload preflight/runs."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split


def supervised_partition(df: pd.DataFrame, target: str, task: str, *,
                         discretize: bool = False, n_bins: int = 4,
                         max_rows: int = 4000, folds: int = 3,
                         seed: int = 42) -> tuple[pd.DataFrame, pd.DataFrame, int, list[dict]]:
    work = df.loc[df[target].notna()].copy()
    operations = []
    if task == "regression" or discretize:
        work[target] = pd.to_numeric(work[target], errors="coerce")
        work = work.loc[np.isfinite(work[target])].copy()
    dropped = len(df) - len(work)
    if dropped:
        operations.append({"action": "drop_rows", "column": target, "count": dropped,
                           "reason": "missing or non-finite target values"})
    if len(work) > max_rows:
        work = work.sample(max_rows, random_state=seed)
        operations.append({"action": "cap_rows", "from": len(df) - dropped,
                           "to": len(work), "count": len(work), "reason": f"row cap {max_rows}"})
    if task == "classification" and not discretize:
        counts = work[target].value_counts()
        keep = counts[counts >= 2].index
        removed = int((~work[target].isin(keep)).sum())
        if removed:
            work = work.loc[work[target].isin(keep)].copy()
            operations.append({"action": "drop_rows", "column": target, "count": removed,
                               "reason": "classes with fewer than two rows cannot be cross-validated"})
        if work[target].nunique() < 2:
            raise ValueError("At least two classes with two usable rows each are required.")
    elif len(work) < 40 or work[target].nunique() < (n_bins if discretize else 2):
        raise ValueError("At least 40 usable numeric target rows are required for two evaluation folds.")

    train, holdout = work, work.iloc[:0]
    if len(work) >= 80:
        stratify = work[target] if task == "classification" and not discretize else None
        try:
            candidate, test = train_test_split(work, test_size=0.2, random_state=seed,
                                              stratify=stratify)
            # Never fall back to an unstratified holdout that loses rare classes.
            viable = (candidate[target].value_counts().min() >= 2
                      if stratify is not None else len(candidate) >= 40)
            if viable:
                train, holdout = candidate, test
        except ValueError:
            pass  # Explicitly disclosed CV-only evaluation for infeasible holdouts.
    n_splits = min(folds, int(train[target].value_counts().min())
                   if task == "classification" and not discretize else len(train) // 20)
    if n_splits < 2:
        raise ValueError("The training portion cannot support at least two evaluation folds.")
    return train.reset_index(drop=True), holdout.reset_index(drop=True), n_splits, operations
