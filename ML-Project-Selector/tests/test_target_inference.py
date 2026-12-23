import numpy as np
import pandas as pd

from mlselector.target_inference import infer_target_and_task


def test_infers_classification_target():
    rng = np.random.default_rng(0)
    n = 100
    X = rng.normal(size=(n, 3))
    df = pd.DataFrame(X, columns=["a", "b", "c"])
    df["target"] = (X[:, 0] > 0).astype(int)
    out = infer_target_and_task(df)
    assert out["task"] == "classification"
    assert out["target"] == "target"


def test_infers_regression_target():
    rng = np.random.default_rng(1)
    n = 120
    X = rng.normal(size=(n, 3))
    df = pd.DataFrame(X, columns=["a", "b", "c"])
    df["y"] = X[:, 0] * 2 + X[:, 1] + rng.normal(size=n) * 0.1
    out = infer_target_and_task(df)
    assert out["task"] == "regression"
    assert out["target"] == "y"


def test_no_plausible_target_falls_back_to_clustering_rule():
    rng = np.random.default_rng(2)
    df = pd.DataFrame(rng.normal(size=(150, 3)), columns=["x1", "x2", "x3"])
    out = infer_target_and_task(df)
    assert out["task"] == "clustering"
    assert out["target"] is None
    assert out["rule"] == "clustering_rule"


def test_correlated_geometric_features_still_fall_back_to_clustering():
    rng = np.random.default_rng(3)
    base = rng.normal(size=120)
    df = pd.DataFrame({
        "sepal length": base + rng.normal(size=120) * 0.1,
        "sepal width": rng.normal(size=120),
        "petal length": base * 2 + rng.normal(size=120) * 0.1,
        "petal width": base * 0.5 + rng.normal(size=120) * 0.1,
    })
    out = infer_target_and_task(df)
    assert out["task"] == "clustering"
    assert out["target"] is None


def test_last_continuous_target_wins_over_low_cardinality_feature():
    rng = np.random.default_rng(4)
    n = 120
    x = rng.normal(size=n)
    df = pd.DataFrame({
        "frequency": x + rng.normal(size=n) * 0.1,
        "chord_length": rng.choice([0.0254, 0.0508, 0.1016], size=n),
        "sound_pressure": x * 2 + rng.normal(size=n) * 0.1,
    })
    out = infer_target_and_task(df)
    assert out["task"] == "regression"
    assert out["target"] == "sound_pressure"
