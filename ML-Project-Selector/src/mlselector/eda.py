"""Bounded pre-run exploratory analysis for uploaded tables.

Everything here is computed from a deterministic sample and a bounded number
of columns.  The output is descriptive: a Pearson coefficient describes linear
association, mutual information describes shared information under the chosen
discretization, and neither proves that the whole dataset is linear/nonlinear
or that a feature causes the target.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.metrics import normalized_mutual_info_score

from .preprocessing import detect_identifier_candidates

SEED = 42
EDA_MAX_ROWS = 2000
EDA_MAX_COLS = 24


def _numeric_columns(df: pd.DataFrame) -> list[str]:
    return [c for c in df.columns
            if pd.api.types.is_numeric_dtype(df[c]) and not pd.api.types.is_bool_dtype(df[c])]


def _column_score(s: pd.Series) -> float:
    if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
        v = pd.to_numeric(s, errors="coerce")
        return float(np.nanvar(v)) if v.notna().any() else 0.0
    return float(s.nunique(dropna=True))


def _bounded_columns(df: pd.DataFrame, target: str | None, max_cols: int) -> tuple[list[str], list[str]]:
    cols = [c for c in df.columns if c != target]
    if len(cols) <= max_cols:
        return cols, []
    scored = [(_column_score(df[c]), str(c)) for c in cols]
    scored.sort(key=lambda x: (-x[0], x[1]))
    keep = [c for _, c in scored[:max_cols]]
    omitted = [c for _, c in scored[max_cols:]]
    # Preserve original order for stable labels.
    keep_set = set(keep)
    return [c for c in cols if c in keep_set], omitted


def _discretize_for_mi(df: pd.DataFrame, cols: list[str]) -> pd.DataFrame:
    out = {}
    for c in cols:
        s = df[c]
        if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
            v = pd.to_numeric(s, errors="coerce")
            uniq = int(v.nunique(dropna=True))
            q = max(2, min(10, uniq))
            try:
                b = pd.qcut(v, q=q, duplicates="drop", labels=False)
            except Exception:
                b = v.rank(method="dense").astype("Int64") - 1
            out[c] = pd.Series(b, index=df.index).astype("float")
        else:
            codes = pd.factorize(s, use_na_sentinel=True)[0].astype(float)
            codes[codes < 0] = np.nan
            out[c] = pd.Series(codes, index=df.index)
    return pd.DataFrame(out, index=df.index)


def _matrix_payload(labels: list[str], values: np.ndarray) -> dict:
    clean = [[None if not np.isfinite(v) else round(float(v), 4) for v in row] for row in values]
    return {"labels": labels, "values": clean}


def compute_eda(df: pd.DataFrame, target: str | None = None,
                max_rows: int = EDA_MAX_ROWS, max_cols: int = EDA_MAX_COLS) -> dict:
    if df is None or len(df) == 0 or len(df.columns) == 0:
        raise ValueError("Cannot analyse an empty table")
    sample = df.sample(min(len(df), max_rows), random_state=SEED).reset_index(drop=True)
    cols, omitted = _bounded_columns(sample, target, max_cols)
    warnings: list[dict] = []
    if omitted:
        warnings.append({
            "code": "eda_column_cap",
            "message": f"EDA used {len(cols)} of {len(cols) + len(omitted)} feature columns; "
                       f"{len(omitted)} were omitted for responsiveness.",
        })
    if len(df) > max_rows:
        warnings.append({
            "code": "eda_row_sample",
            "message": f"EDA used a deterministic sample of {max_rows} of {len(df)} rows.",
        })

    numeric = [c for c in cols if c in _numeric_columns(sample)]
    categorical = [c for c in cols if c not in numeric]
    pearson = None
    high_corr: list[dict] = []
    if len(numeric) >= 2:
        num = sample[numeric].apply(pd.to_numeric, errors="coerce")
        with np.errstate(invalid="ignore", divide="ignore"):
            corr = num.corr(method="pearson").to_numpy(dtype=float)
        pearson = _matrix_payload(numeric, corr)
        for i in range(len(numeric)):
            for j in range(i + 1, len(numeric)):
                v = corr[i, j]
                if np.isfinite(v) and abs(v) >= 0.9:
                    high_corr.append({
                        "a": numeric[i], "b": numeric[j],
                        "pearson": round(float(v), 4),
                    })
    else:
        warnings.append({
            "code": "not_enough_numeric",
            "message": "A Pearson heatmap needs at least two numeric feature columns.",
        })

    mi = None
    if len(cols) >= 2:
        binned = _discretize_for_mi(sample, cols)
        k = len(cols)
        values = np.full((k, k), np.nan, dtype=float)
        for i in range(k):
            observed = binned.iloc[:, i].dropna()
            if len(observed) >= 10 and observed.nunique() > 1:
                values[i, i] = 1.0
            for j in range(i + 1, k):
                a = binned.iloc[:, i].to_numpy()
                b = binned.iloc[:, j].to_numpy()
                mask = np.isfinite(a) & np.isfinite(b)
                # Missingness is not an observed category. Constant observed
                # columns also carry no pairwise association information.
                if mask.sum() >= 10 and np.unique(a[mask]).size > 1 and np.unique(b[mask]).size > 1:
                    try:
                        v = normalized_mutual_info_score(a[mask], b[mask], average_method="arithmetic")
                    except Exception:
                        v = np.nan
                    values[i, j] = values[j, i] = v
        mi = _matrix_payload(cols, values)

    # Data-quality insights.
    missing = []
    for c in df.columns:
        m = int(df[c].isna().sum())
        if m:
            missing.append({"column": str(c), "missing": m,
                            "rate": round(float(m / len(df)), 4)})
    constants = [str(c) for c in df.columns if df[c].nunique(dropna=True) <= 1]
    duplicate_rows = int(df.duplicated().sum())
    duplicate_columns: list[list[str]] = []
    probe = sample.head(min(200, len(sample)))
    candidates: dict[tuple, list[str]] = {}
    for c in df.columns:
        key = tuple(probe[c].astype(str).fillna("∅").tolist())
        candidates.setdefault(key, []).append(c)
    for possible in candidates.values():
        if len(possible) < 2:
            continue
        verified: list[str] = []
        for col in possible:
            match = next((other for other in verified if df[other].equals(df[col])), None)
            if match is not None:
                duplicate_columns.append([str(match), str(col)])
            else:
                verified.append(col)
    identifiers = detect_identifier_candidates(sample)
    categorical_info = []
    for c in categorical:
        s = sample[c]
        top = s.value_counts(dropna=True).head(5)
        categorical_info.append({
            "column": str(c),
            "n_unique": int(s.nunique(dropna=True)),
            "top_values": [{"value": str(k), "count": int(v)} for k, v in top.items()],
        })
    numeric_distributions = []
    for c in numeric:
        v = pd.to_numeric(sample[c], errors="coerce").dropna()
        if len(v) == 0:
            continue
        counts, edges = np.histogram(v.to_numpy(dtype=float), bins=min(10, max(3, int(np.sqrt(len(v))))))
        numeric_distributions.append({
            "column": str(c),
            "min": float(v.min()), "max": float(v.max()),
            "mean": float(v.mean()), "median": float(v.median()),
            "std": float(v.std()) if len(v) > 1 else 0.0,
            "bins": [{"from": float(edges[i]), "to": float(edges[i + 1]),
                      "count": int(counts[i])} for i in range(len(counts))],
        })

    return {
        "n_rows": int(len(df)),
        "n_cols": int(df.shape[1]),
        "sampled_rows": int(len(sample)),
        "target_excluded": target,
        "columns_used": [str(c) for c in cols],
        "columns_omitted": [str(c) for c in omitted],
        "pearson": pearson,
        "mutual_information": mi,
        "high_correlation_pairs": high_corr,
        "missing": missing,
        "constant_columns": constants,
        "duplicate_rows": duplicate_rows,
        "duplicate_columns": duplicate_columns,
        "potential_identifiers": identifiers,
        "categorical_columns": categorical_info,
        "numeric_distributions": numeric_distributions,
        "warnings": warnings,
        "interpretation": {
            "pearson": "Pearson measures linear association between numeric feature pairs only.",
            "mutual_information": ("Mutual information measures shared information after deterministic "
                                    "discretization, using only pairwise observed rows. Constant pairs "
                                    "and pairs with fewer than ten observations are unavailable (null). "
                                    "A low Pearson value with a relatively high MI value "
                                   "suggests a possible nonlinear dependency, but MI does not prove "
                                   "nonlinearity or causation."),
            "scope": ("These matrices describe feature associations, not the whole dataset and not "
                      "the target relationship. They do not establish that the data are linear or nonlinear."),
        },
    }
