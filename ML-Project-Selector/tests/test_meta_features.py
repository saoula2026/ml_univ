import numpy as np
import pandas as pd

from mlselector.meta_features import (
    META_FEATURE_NAMES, extract_meta_features, feature_row,
)
from mlselector.meta_collection import prepare_table


def _clf_df():
    rng = np.random.default_rng(0)
    n = 80
    X = rng.normal(size=(n, 3))
    y = (X[:, 0] + X[:, 1] > 0).astype(int)
    df = pd.DataFrame(X, columns=["a", "b", "c"])
    df["target"] = y
    return df


def test_features_are_deterministic_and_complete():
    df = _clf_df()
    a = extract_meta_features(df, "target")
    b = extract_meta_features(df, "target")
    assert list(a) == META_FEATURE_NAMES
    assert len(feature_row(df, "target")) == len(META_FEATURE_NAMES)
    for k in META_FEATURE_NAMES:
        if np.isnan(a[k]):
            assert np.isnan(b[k])
        else:
            assert a[k] == b[k]


def test_target_features_distinguish_shapes():
    rng = np.random.default_rng(1)
    n = 120
    X = rng.normal(size=(n, 3))
    clf = pd.DataFrame(X, columns=["a", "b", "c"])
    clf["target"] = (X[:, 0] > 0).astype(int)
    reg = pd.DataFrame(X, columns=["a", "b", "c"])
    reg["target"] = X[:, 0] * 3 + rng.normal(size=n)
    fc = extract_meta_features(clf, "target")
    fr = extract_meta_features(reg, "target")
    assert fc["target_n_unique_log"] < fr["target_n_unique_log"]
    assert fr["target_is_numeric"] == 1.0
    assert fr["landmarker_ridge_r2"] > 0.2


def test_prepare_table_keeps_continuous_features():
    rng = np.random.default_rng(2)
    n = 100
    df = pd.DataFrame(rng.normal(size=(n, 4)), columns=["x1", "x2", "x3", "x4"])
    df["target"] = df["x1"] * 2 + rng.normal(size=n)
    prepared, info = prepare_table(df, "target", "regression", max_rows=1000)
    assert "x1" in prepared.columns and "x2" in prepared.columns
    assert info["used_n_rows"] == 100
