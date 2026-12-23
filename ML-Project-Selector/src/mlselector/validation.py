"""Task/target compatibility validation for uploaded tables.

The user still chooses the mode and task.  This module prevents configurations
that would silently change the prediction problem (for example, factorizing a
continuous target into hundreds of classes) and returns actionable warnings
for configurations that are technically possible but easy to misread.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from .preprocessing import detect_identifier_candidates
from .evaluation import supervised_partition

CONTINUOUS_UNIQUE_THRESHOLD = 20
MAX_CLASSES_FOR_CLASSIFICATION = 50


def _issue(code: str, message: str, **extra) -> dict:
    return {"code": code, "message": message, **extra}


def _numeric_series(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s, errors="coerce")


def target_summary(df: pd.DataFrame, target: str) -> dict:
    s = df[target]
    n = len(s)
    nuniq = int(s.nunique(dropna=True))
    missing = int(s.isna().sum())
    numeric = pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)
    values = _numeric_series(s)
    integer_like = False
    if numeric and values.notna().any():
        v = values.dropna()
        integer_like = bool((v % 1 == 0).mean() > 0.95)
    return {
        "column": str(target),
        "dtype": str(s.dtype),
        "numeric": bool(numeric),
        "n": int(n),
        "n_unique": nuniq,
        "unique_ratio": float(nuniq / max(n, 1)),
        "missing": missing,
        "missing_rate": float(missing / max(n, 1)),
        "integer_like": integer_like,
        "numeric_parse_rate": float(values.notna().mean()) if n else 0.0,
        "is_binary_01": bool(
            nuniq <= 2 and values.notna().any()
            and set(values.dropna().unique()).issubset({0.0, 1.0})
        ),
    }


def _identifier_columns(df: pd.DataFrame) -> set[str]:
    return {c["column"] for c in detect_identifier_candidates(df) if c["confidence"] >= 0.65}


def validate_configuration(
    df: pd.DataFrame,
    mode: str,
    task: str | None = None,
    target: str | None = None,
    *,
    discretize: bool = False,
    n_bins: int = 4,
) -> dict:
    """Validate a user-selected configuration without running an analysis.

    Returns ``{ok, errors, warnings, target, options}``.  Errors block a run;
    warnings are shown next to the configuration and in the results.
    """
    errors: list[dict] = []
    warnings: list[dict] = []
    options: dict = {}

    if mode not in ("supervised", "unsupervised"):
        errors.append(_issue("invalid_mode", "Mode must be 'supervised' or 'unsupervised'."))
        return {"ok": False, "errors": errors, "warnings": warnings,
                "target": None, "options": options}

    if mode == "unsupervised":
        warnings.append(_issue(
            "no_target_in_unsupervised",
            "Unsupervised mode uses no target column. Any target-like column is treated as a feature.",
        ))
        return {"ok": True, "errors": errors, "warnings": warnings,
                "target": None, "options": options}

    if task not in ("classification", "regression"):
        errors.append(_issue(
            "invalid_task",
            "Supervised mode requires task 'classification' or 'regression'.",
        ))
        return {"ok": False, "errors": errors, "warnings": warnings,
                "target": None, "options": options}
    if not target or target not in df.columns:
        errors.append(_issue(
            "target_not_found", f"Target column '{target}' was not found in the uploaded table."
        ))
        return {"ok": False, "errors": errors, "warnings": warnings,
                "target": None, "options": options}

    summary = target_summary(df, target)
    options["target_summary"] = summary

    if summary["missing"] == summary["n"]:
        errors.append(_issue("target_all_missing", "The target column has no observed values."))
    elif summary["missing_rate"] >= 0.5:
        warnings.append(_issue(
            "target_high_missingness",
            f"{summary['missing_rate']:.1%} of target values are missing; those rows will be dropped.",
        ))
    if summary["n_unique"] < 2:
        errors.append(_issue(
            "target_constant", "The target has fewer than two distinct observed values."
        ))

    id_cols = _identifier_columns(df)
    if target in id_cols:
        errors.append(_issue(
            "target_looks_like_identifier",
            "The selected target looks like an identifier. Predicting an identifier is not a meaningful task.",
        ))

    if task == "classification":
        if summary["numeric"] and summary["n_unique"] > CONTINUOUS_UNIQUE_THRESHOLD:
            options["discretize"] = {
                "available": True,
                "default_bins": 4,
                "allowed_bins": [3, 4, 5],
            }
            if discretize:
                if n_bins not in (3, 4, 5):
                    errors.append(_issue(
                        "invalid_bin_count", "Discretization requires 3, 4 or 5 bins."
                    ))
                else:
                    warnings.append(_issue(
                        "target_will_be_discretized",
                        f"The continuous target will be converted into {n_bins} quantile bins. "
                        "This changes the original prediction problem; the reported classes are bins, not the original values.",
                    ))
            else:
                errors.append(_issue(
                    "continuous_target_for_classification",
                    f"The target is numeric with {summary['n_unique']} distinct values. "
                    "Classification would turn nearly every value into its own class. "
                    "Choose regression, or explicitly enable 3–5 bin discretization and accept that the problem changes.",
                ))
        elif not summary["numeric"] and summary["n_unique"] > MAX_CLASSES_FOR_CLASSIFICATION:
            errors.append(_issue(
                "too_many_classes",
                f"The target has {summary['n_unique']} distinct text values. "
                "This is too many classes for a reliable quick classification run; "
                "consider regression if the values are numeric, or group rare categories first.",
            ))
        elif not summary["numeric"] and summary["unique_ratio"] > 0.5:
            warnings.append(_issue(
                "high_cardinality_target",
                "The target is text with a high unique ratio; check that it is a label and not an identifier or free text.",
            ))
    else:  # regression
        if not summary["numeric"]:
            if summary["numeric_parse_rate"] < 0.95:
                errors.append(_issue(
                    "categorical_target_for_regression",
                    "Regression requires a numeric target, but the selected column contains text or non-numeric values. "
                    "Choose classification, or convert the target to a numeric scale first.",
                ))
            else:
                warnings.append(_issue(
                    "target_coerced_to_numeric",
                    "The target is stored as text but almost all values parse as numbers; it will be coerced to numeric.",
                ))
        if summary["n_unique"] < 5:
            if summary["is_binary_01"]:
                warnings.append(_issue(
                    "binary_target_regression",
                    "The target is binary (0/1). Regression can run, but RMSE/MAE/R² describe a 0–1 scale and are easy to misread; "
                    "classification is usually the appropriate task.",
                ))
            elif summary["n_unique"] >= 2:
                warnings.append(_issue(
                    "few_distinct_target_values",
                    f"The target has only {summary['n_unique']} distinct values. Regression is technically possible but may be misleading.",
                ))

    if summary["missing_rate"] > 0 and summary["missing"] < summary["n"]:
        options["rows_with_missing_target"] = summary["missing"]

    if not errors:
        try:
            supervised_partition(df, target, task, discretize=discretize, n_bins=n_bins)
        except ValueError as exc:
            errors.append(_issue("insufficient_rows_for_evaluation", str(exc)))

    return {
        "ok": not errors,
        "errors": errors,
        "warnings": warnings,
        "target": summary,
        "options": options,
    }
