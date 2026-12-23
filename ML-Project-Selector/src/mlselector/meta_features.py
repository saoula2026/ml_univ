"""Raw-table meta-features for the learned selector.

Everything here is computed from the table itself.  We deliberately do NOT
read OpenML quality fields such as ``NumberOfClasses``: those would leak the
answer into the meta-features.  Cardinality, entropy, skewness and the
landmarker scores below are measured from the actual column values.

The feature vector is intentionally small, numeric and deterministic so it
can be persisted with the selector and reproduced on an uploaded CSV.
"""
from __future__ import annotations

import math
from typing import Iterable

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.compose import ColumnTransformer
from sklearn.base import clone
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import r2_score
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

SEED = 42
LANDMARKER_MAX_ROWS = 1500
CORRELATION_MAX_ROWS = 2000

META_FEATURE_NAMES: list[str] = [
    "n_rows_log",
    "n_cols_log",
    "numeric_ratio",
    "categorical_ratio",
    "bool_ratio",
    "datetime_ratio",
    "missing_rate",
    "max_col_missing_rate",
    "n_cols_with_missing_ratio",
    "constant_col_ratio",
    "duplicate_row_rate",
    "mean_unique_ratio",
    "max_unique_ratio",
    "mean_abs_skew",
    "max_abs_skew",
    "mean_kurtosis",
    "mean_cat_entropy",
    "max_cat_entropy",
    "mean_abs_corr",
    "max_abs_corr",
    "frac_abs_corr_gt_0_9",
    "target_missing_rate",
    "target_is_numeric",
    "target_is_integer_like",
    "target_n_unique_log",
    "target_unique_ratio",
    "target_entropy",
    "target_top_freq",
    "target_imbalance",
    "target_skew",
    "target_abs_skew",
    "target_std",
    "target_range",
    "target_cv",
    "target_corr_mean_abs",
    "target_corr_max_abs",
    "landmarker_logistic_accuracy",
    "landmarker_tree_accuracy",
    "landmarker_ridge_r2",
    "landmarker_tree_r2",
    "landmarker_binned_logistic_accuracy",
]


def _finite(v) -> float:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return float("nan")
    return f if math.isfinite(f) else float("nan")


def _entropy_bits(counts: Iterable[float]) -> float:
    c = np.asarray([x for x in counts if x > 0], dtype=float)
    if c.size == 0:
        return 0.0
    p = c / c.sum()
    return float(-(p * np.log2(p)).sum())


def _normalized_entropy(counts: Iterable[float]) -> float:
    c = np.asarray([x for x in counts if x > 0], dtype=float)
    if c.size <= 1:
        return 0.0
    h = _entropy_bits(c)
    return float(h / math.log2(c.size)) if math.log2(c.size) > 0 else 0.0


def _kind(s: pd.Series) -> str:
    if pd.api.types.is_bool_dtype(s):
        return "bool"
    if pd.api.types.is_datetime64_any_dtype(s):
        return "datetime"
    if pd.api.types.is_numeric_dtype(s):
        return "numeric"
    return "categorical"


def _numeric_frame(df: pd.DataFrame) -> pd.DataFrame:
    cols = [c for c in df.columns if _kind(df[c]) == "numeric"]
    return df[cols].apply(pd.to_numeric, errors="coerce")


def _corr_summary(df: pd.DataFrame, exclude: str | None = None) -> tuple[float, float, float]:
    num = _numeric_frame(df)
    if exclude is not None and exclude in num.columns:
        num = num.drop(columns=[exclude])
    if num.shape[1] < 2 or len(num) < 3:
        return (float("nan"), float("nan"), float("nan"))
    sample = num.sample(min(len(num), CORRELATION_MAX_ROWS), random_state=SEED)
    with np.errstate(invalid="ignore", divide="ignore"):
        corr = sample.corr().to_numpy(dtype=float)
    vals = corr[np.triu_indices_from(corr, k=1)]
    vals = np.abs(vals[np.isfinite(vals)])
    if vals.size == 0:
        return (float("nan"), float("nan"), float("nan"))
    return (float(vals.mean()), float(vals.max()), float((vals > 0.9).mean()))


def _preprocessor(df: pd.DataFrame, target: str) -> ColumnTransformer:
    features = df.drop(columns=[target])
    numeric = [c for c in features.columns if _kind(features[c]) == "numeric"]
    categorical = [c for c in features.columns if _kind(features[c]) != "numeric"]
    steps = []
    if numeric:
        steps.append(("num", Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]), numeric))
    if categorical:
        steps.append(("cat", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)),
        ]), categorical))
    return ColumnTransformer(steps, remainder="drop")


def make_preprocessor(df: pd.DataFrame, target: str) -> ColumnTransformer:
    """Public alias used by the quick-evaluation and meta-label pipelines."""
    return _preprocessor(df, target)


def _landmarker_scores(df: pd.DataFrame, target: str) -> dict:
    """Small, fixed-seed CV runs used as meta-features.

    These are *features*, not the final evaluation: the selector's own
    evaluation is grouped by dataset and happens in ``meta_model.py``.
    Preprocessing is part of each CV pipeline, so imputation/scaling/encoding
    statistics are fitted on training folds only.
    """
    out = {
        "landmarker_logistic_accuracy": float("nan"),
        "landmarker_tree_accuracy": float("nan"),
        "landmarker_ridge_r2": float("nan"),
        "landmarker_tree_r2": float("nan"),
        "landmarker_binned_logistic_accuracy": float("nan"),
    }
    if target not in df.columns:
        return out
    d = df.sample(min(len(df), LANDMARKER_MAX_ROWS), random_state=SEED).reset_index(drop=True)
    y_raw = d[target]
    if y_raw.isna().all():
        return out
    prep = _preprocessor(d, target)

    # Classification-style landmarkers: usable for categorical targets and
    # for low-cardinality numeric targets (a common classification shape).
    try:
        valid = y_raw.notna().to_numpy()
        y_codes = pd.factorize(y_raw[valid])[0]
        Xc = d.loc[valid].drop(columns=[target])
        counts = pd.Series(y_codes).value_counts()
        if 2 <= len(counts) <= 50 and counts.min() >= 3:
            cv = StratifiedKFold(3, shuffle=True, random_state=SEED)
            logit = Pipeline([
                ("prep", clone(prep)),
                ("model", LogisticRegression(max_iter=500, random_state=SEED)),
            ])
            tree = Pipeline([
                ("prep", clone(prep)),
                ("model", DecisionTreeClassifier(max_depth=5, random_state=SEED)),
            ])
            out["landmarker_logistic_accuracy"] = _finite(
                cross_val_score(logit, Xc, y_codes, cv=cv, scoring="accuracy").mean())
            out["landmarker_tree_accuracy"] = _finite(
                cross_val_score(tree, Xc, y_codes, cv=cv, scoring="accuracy").mean())
            out["landmarker_ridge_r2"] = _finite(
                cross_val_score(
                    Pipeline([("prep", clone(prep)), ("model", Ridge(alpha=1.0))]),
                    Xc, y_codes, cv=cv, scoring="r2").mean())
    except Exception:
        pass

    # Regression-style landmarkers: only when the target is numeric with
    # enough distinct values to make a continuous prediction meaningful.
    try:
        y_num = pd.to_numeric(y_raw, errors="coerce")
        if y_num.notna().sum() >= 20 and y_num.nunique() > 5:
            mask = y_num.notna().to_numpy()
            Xr = d.loc[mask].drop(columns=[target])
            yr = y_num.to_numpy()[mask]
            cv = KFold(3, shuffle=True, random_state=SEED)
            out["landmarker_ridge_r2"] = _finite(
                cross_val_score(
                    Pipeline([("prep", clone(prep)), ("model", Ridge(alpha=1.0))]),
                    Xr, yr, cv=cv, scoring="r2").mean())
            out["landmarker_tree_r2"] = _finite(
                cross_val_score(
                    Pipeline([("prep", clone(prep)),
                              ("model", DecisionTreeRegressor(max_depth=6, random_state=SEED))]),
                    Xr, yr, cv=cv, scoring="r2").mean())
            # Binned classification landmarker gives a scale-free signal.
            bins = min(5, int(y_num.nunique()))
            if bins >= 2:
                b = pd.qcut(y_num, q=bins, duplicates="drop", labels=False)
                if b.nunique() >= 2:
                    maskb = b.notna().to_numpy()
                    Xb = d.loc[maskb].drop(columns=[target])
                    bc = b.to_numpy()[maskb]
                    cnt = pd.Series(bc).value_counts()
                    if cnt.min() >= 3:
                        cvb = StratifiedKFold(3, shuffle=True, random_state=SEED)
                        out["landmarker_binned_logistic_accuracy"] = _finite(
                            cross_val_score(
                                Pipeline([("prep", clone(prep)),
                                          ("model", LogisticRegression(max_iter=500, random_state=SEED))]),
                                Xb, bc, cv=cvb, scoring="accuracy").mean())
    except Exception:
        pass
    return out


def extract_meta_features(df: pd.DataFrame, target: str | None = None,
                          landmarkers: bool = True,
                          n_rows_override: int | None = None,
                          n_cols_override: int | None = None) -> dict:
    """Return a flat dict of raw-table meta-features.

    ``target`` may be None (clustering / target detection); target-specific
    features and landmarkers are then NaN.  No dataset identifier or target
    name is included, so the selector cannot memorise a dataset.
    Set ``landmarkers=False`` for a cheap target-candidate scan.
    """
    if df is None or len(df) == 0 or len(df.columns) == 0:
        raise ValueError("Cannot extract meta-features from an empty table")
    n_rows, n_cols = df.shape
    size_rows = int(n_rows_override or n_rows)
    size_cols = int(n_cols_override or n_cols)
    kinds = {c: _kind(df[c]) for c in df.columns}
    n_num = sum(v == "numeric" for v in kinds.values())
    n_cat = sum(v == "categorical" for v in kinds.values())
    n_bool = sum(v == "bool" for v in kinds.values())
    n_dt = sum(v == "datetime" for v in kinds.values())

    miss = df.isna().mean()
    nunique = df.nunique(dropna=True)
    unique_ratio = (nunique / max(n_rows, 1)).astype(float)
    constant = [c for c in df.columns if nunique.get(c, 0) <= 1]

    num = _numeric_frame(df)
    if num.shape[1]:
        skew = num.skew(numeric_only=True).abs()
        kurt = num.kurtosis(numeric_only=True)
        mean_abs_skew = _finite(skew.mean())
        max_abs_skew = _finite(skew.max())
        mean_kurt = _finite(kurt.mean())
    else:
        mean_abs_skew = max_abs_skew = mean_kurt = float("nan")

    cat_entropies = []
    for c in df.columns:
        if kinds[c] == "categorical":
            cat_entropies.append(_normalized_entropy(df[c].value_counts(dropna=True)))
    mean_cat_entropy = float(np.mean(cat_entropies)) if cat_entropies else 0.0
    max_cat_entropy = float(np.max(cat_entropies)) if cat_entropies else 0.0

    mean_corr, max_corr, frac_corr = _corr_summary(df)

    feats = {
        "n_rows_log": math.log1p(size_rows),
        "n_cols_log": math.log1p(size_cols),
        "numeric_ratio": n_num / n_cols,
        "categorical_ratio": n_cat / n_cols,
        "bool_ratio": n_bool / n_cols,
        "datetime_ratio": n_dt / n_cols,
        "missing_rate": _finite(miss.mean()),
        "max_col_missing_rate": _finite(miss.max()),
        "n_cols_with_missing_ratio": _finite((miss > 0).mean()),
        "constant_col_ratio": len(constant) / n_cols,
        "duplicate_row_rate": _finite(df.duplicated().mean()),
        "mean_unique_ratio": _finite(unique_ratio.mean()),
        "max_unique_ratio": _finite(unique_ratio.max()),
        "mean_abs_skew": mean_abs_skew,
        "max_abs_skew": max_abs_skew,
        "mean_kurtosis": mean_kurt,
        "mean_cat_entropy": mean_cat_entropy,
        "max_cat_entropy": max_cat_entropy,
        "mean_abs_corr": mean_corr,
        "max_abs_corr": max_corr,
        "frac_abs_corr_gt_0_9": frac_corr,
    }

    # Target-specific features, computed from the raw candidate column only.
    target_feats = {k: float("nan") for k in META_FEATURE_NAMES if k.startswith("target_")}
    if target is not None and target in df.columns:
        y = df[target]
        y_num = pd.to_numeric(y, errors="coerce")
        is_num = _kind(y) == "numeric"
        nuniq = int(y.nunique(dropna=True))
        vc = y.value_counts(dropna=True)
        top_freq = float(vc.iloc[0] / max(vc.sum(), 1)) if len(vc) else float("nan")
        imbalance = float(vc.max() / vc.min()) if len(vc) > 1 and vc.min() > 0 else float("nan")
        if is_num and y_num.notna().sum() > 2:
            skew = _finite(stats.skew(y_num.dropna(), nan_policy="omit"))
            std = _finite(y_num.std())
            mean = _finite(y_num.mean())
            rng = _finite(y_num.max() - y_num.min())
            cv = _finite(std / abs(mean)) if mean not in (0.0, float("nan")) else float("nan")
        else:
            skew = std = mean = rng = cv = float("nan")
        corrs = []
        for c in df.columns:
            if c == target or _kind(df[c]) != "numeric":
                continue
            other = pd.to_numeric(df[c], errors="coerce")
            if other.notna().sum() > 2 and y_num.notna().sum() > 2:
                r = other.corr(y_num)
                if np.isfinite(r):
                    corrs.append(abs(float(r)))
        target_feats.update({
            "target_missing_rate": _finite(y.isna().mean()),
            "target_is_numeric": 1.0 if is_num else 0.0,
            "target_is_integer_like": _finite(
                (y_num.dropna() % 1 == 0).mean()) if is_num and y_num.notna().any() else 0.0,
            "target_n_unique_log": math.log1p(nuniq),
            "target_unique_ratio": nuniq / max(size_rows, 1),
            "target_entropy": _normalized_entropy(vc.to_numpy()),
            "target_top_freq": top_freq,
            "target_imbalance": imbalance,
            "target_skew": skew,
            "target_abs_skew": abs(skew) if np.isfinite(skew) else float("nan"),
            "target_std": std,
            "target_range": rng,
            "target_cv": cv,
            "target_corr_mean_abs": float(np.mean(corrs)) if corrs else float("nan"),
            "target_corr_max_abs": float(np.max(corrs)) if corrs else float("nan"),
        })
    feats.update(target_feats)

    if landmarkers and target is not None and target in df.columns:
        feats.update(_landmarker_scores(df, target))
    else:
        feats.update({k: float("nan") for k in META_FEATURE_NAMES if k.startswith("landmarker_")})
    return {k: _finite(feats.get(k, float("nan"))) for k in META_FEATURE_NAMES}


def feature_row(df: pd.DataFrame, target: str | None = None,
                landmarkers: bool = True) -> list[float]:
    """Ordered vector matching ``META_FEATURE_NAMES``."""
    f = extract_meta_features(df, target, landmarkers=landmarkers)
    return [f[k] for k in META_FEATURE_NAMES]
