from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from mlselector.api import create_app
from mlselector.eda import compute_eda
from mlselector.ingestion import read_table
from mlselector.preprocessing import (
    detect_identifier_candidates, prepare_clustering_table, prepare_user_table,
)
from mlselector.quick_evaluate import (
    analyze_supervised, analyze_unsupervised, quick_supervised,
)
from mlselector.validation import validate_configuration

DEMO = Path(__file__).parent / "fixtures" / "demo"


def _clf(n=120, seed=0):
    rng = np.random.default_rng(seed)
    X = rng.normal(size=(n, 3))
    df = pd.DataFrame(X, columns=["feature_a", "feature_b", "feature_c"])
    df["label"] = (X[:, 0] + X[:, 1] > 0).astype(int)
    return df


def _reg(n=120, seed=1):
    rng = np.random.default_rng(seed)
    X = rng.normal(size=(n, 3))
    df = pd.DataFrame(X, columns=["x1", "x2", "x3"])
    df["y"] = 2 * X[:, 0] - X[:, 1] + rng.normal(size=n) * 0.1
    return df


def test_preview_bounds_and_omitted_rows():
    client = TestClient(create_app())
    df = pd.DataFrame(
        np.arange(40 * 30, dtype=float).reshape(40, 30),
        columns=[f"col_{i}" for i in range(30)],
    )
    csv = df.to_csv(index=False).encode()
    r = client.post("/api/preview", files={"file": ("wide.csv", csv, "text/csv")})
    assert r.status_code == 200, r.text
    body = r.json()
    pv = body["preview"]
    assert pv["total_rows"] == 40 and pv["total_columns"] == 30
    assert len(pv["shown_columns"]) == 10
    assert len(pv["omitted_columns"]) == 20
    assert len(pv["head"]) == 10 and len(pv["tail"]) == 10
    assert pv["omitted_rows"] == 20
    assert set(pv["head"][0]) == set(pv["shown_columns"])
    assert len(body["columns"]) == 30
    assert all("missing_rate" in c for c in body["columns"])


def test_ingestion_arabic_encodings_missing_tokens_and_duplicate_headers():
    text = "العمر,الدخل,النتيجة\n23,?,1\n35,500,0\n"
    df, meta = read_table(text.encode("cp1256"), "arabic.csv")
    assert meta["encoding"] == "cp1256"
    assert list(df.columns) == ["العمر", "الدخل", "النتيجة"]
    assert pd.isna(df.loc[0, "الدخل"])
    assert meta["missing_tokens"]["الدخل"]["?"] == 1

    dup, dmeta = read_table(b"a,a,b\n1,2,3\n4,5,6\n", "dup.csv")
    assert dmeta["duplicate_headers"] == 1
    assert len(dup.columns) == 3 and len(set(dup.columns)) == 3
    assert any(w["code"] == "duplicate_headers" for w in dmeta["warnings"])

    quoted, qmeta = read_table(b'"a,b";"c;d";e\n1;2;3\n4;5;6\n', "quoted.csv")
    assert qmeta["delimiter"] == "semicolon"
    assert list(quoted.columns) == ["a,b", "c;d", "e"]


def test_validation_rules_and_discretization_path():
    clf = _clf()
    continuous = clf.copy()
    continuous["target"] = np.linspace(0, 100, len(continuous))
    v = validate_configuration(continuous, "supervised", "classification", "target")
    assert not v["ok"]
    assert v["errors"][0]["code"] == "continuous_target_for_classification"
    assert v["options"]["discretize"]["allowed_bins"] == [3, 4, 5]

    ok = validate_configuration(continuous, "supervised", "classification", "target",
                                discretize=True, n_bins=4)
    assert ok["ok"]
    assert any(w["code"] == "target_will_be_discretized" for w in ok["warnings"])

    text_target = clf.copy()
    text_target["target"] = ["cat", "dog"] * (len(text_target) // 2)
    vr = validate_configuration(text_target, "supervised", "regression", "target")
    assert not vr["ok"]
    assert vr["errors"][0]["code"] == "categorical_target_for_regression"

    binary = _clf()
    vb = validate_configuration(binary, "supervised", "regression", "label")
    assert vb["ok"]
    assert any(w["code"] == "binary_target_regression" for w in vb["warnings"])

    with pytest.raises(ValueError, match="Classification"):
        analyze_supervised(continuous, "target", "classification")
    res = quick_supervised(continuous, "target", "classification",
                           ["logistic_regression", "decision_tree_gini"],
                           discretize=True, n_bins=3)
    assert {"f1_macro", "accuracy"} <= set(res["metrics"])
    assert res["protocol"]["discretized"] is True
    assert any(w["code"] == "target_discretized" for w in res["warnings"])


def test_index_identifier_distinction_and_clustering_exclusion():
    rng = np.random.default_rng(3)
    n = 120
    df = pd.DataFrame({
        "row_index": np.arange(n),
        "user_id": [f"U{i}" for i in range(n)],
        "Standard-of-living_index": rng.integers(0, 5, n),
        "x1": rng.normal(size=n),
        "x2": rng.normal(size=n),
    })
    df.index = pd.Index([f"r{i}" for i in range(n)])
    df["target"] = (df["x1"] > 0).astype(int)
    candidates = {c["column"] for c in detect_identifier_candidates(df)}
    assert {"row_index", "user_id"} <= candidates
    assert "Standard-of-living_index" not in candidates

    prepared, info, ops = prepare_user_table(df, "target", "classification")
    assert prepared.index.equals(pd.RangeIndex(len(prepared)))
    assert "user_id" not in prepared.columns and "row_index" not in prepared.columns
    assert "Standard-of-living_index" in prepared.columns
    dropped = [c["column"] for op in ops if op["action"] == "drop_columns"
               for c in op["columns"]]
    assert "user_id" in dropped

    # Technical index is not a feature even without an explicit ID column.
    plain = pd.DataFrame({"x": rng.normal(size=50), "target": [0, 1] * 25})
    plain.index = pd.Index([f"id_{i}" for i in range(50)])
    X, names, cinfo, cops = prepare_clustering_table(plain.drop(columns=["target"]))
    assert X.shape[0] == 50 and names == ["x"]

    clu = pd.DataFrame(rng.normal(size=(80, 2)), columns=["x", "y"])
    clu["user_id"] = np.arange(80)
    _, _, _, cl_ops = prepare_clustering_table(clu)
    dropped_cl = [c["column"] for op in cl_ops if op["action"] == "drop_columns"
                  for c in op["columns"]]
    assert dropped_cl == ["user_id"]


def test_eda_linear_vs_nonlinear_wording_and_insights():
    rng = np.random.default_rng(4)
    n = 250
    x = rng.uniform(-2, 2, n)
    z = rng.normal(size=n)
    df = pd.DataFrame({
        "x": x,
        "linear": 2 * x + rng.normal(size=n) * 0.05,
        "quadratic": x ** 2 + rng.normal(size=n) * 0.05,
        "constant": 1.0,
        "dup": x.copy(),
        "id": np.arange(n),
        "cat": rng.choice(["a", "b"], n),
    })
    out = compute_eda(df)
    labels = out["pearson"]["labels"]
    i, j = labels.index("x"), labels.index("linear")
    assert abs(out["pearson"]["values"][i][j]) > 0.9
    assert any(p["a"] == "x" and p["b"] == "dup" for p in out["high_correlation_pairs"])
    assert "constant" in out["constant_columns"]
    assert any(set(pair) == {"x", "dup"} for pair in out["duplicate_columns"])
    assert any(c["column"] == "id" for c in out["potential_identifiers"])
    mi_labels = out["mutual_information"]["labels"]
    mi_x = mi_labels.index("x")
    mi_q = mi_labels.index("quadratic")
    assert out["mutual_information"]["values"][mi_x][mi_q] > 0.2
    text = " ".join(out["interpretation"].values()).lower()
    assert "does not prove" in text and "causation" in text
    assert "not establish that the data are linear or nonlinear" in text


def test_analysis_results_are_task_appropriate():
    clf = analyze_supervised(_clf(), "label", "classification")
    assert "roc_auc" in clf["metrics"] and "roc" in clf["plots"]
    assert clf["plots"]["kind"] == "confusion_matrix"
    assert clf["feature_importance"]
    assert clf["selection_rationale"]["evaluation"] == "locked_holdout"
    assert "operations" in clf and "prepared_info" in clf["protocol"]

    reg = analyze_supervised(_reg(), "y", "regression")
    assert "residuals" in reg["plots"] and "predicted_vs_actual" in reg["plots"]
    assert "roc_auc" not in reg["metrics"] and "roc" not in reg["plots"]
    assert reg["plots"]["residuals"]["summary"]["mean"] is not None

    rng = np.random.default_rng(5)
    clusters = pd.DataFrame(rng.normal(size=(100, 2)), columns=["x", "y"])
    clusters["id"] = range(100)
    clu = analyze_unsupervised(clusters)
    assert "roc_auc" not in clu["metrics"]
    assert "roc" not in clu["plots"]
    assert clu["plots"]["sweep"]["kmeans"]
    assert clu["plots"]["pca_clusters"]["explained_variance"]
    assert clu["target"] is None
    assert any(op["action"] == "drop_columns" for op in clu["operations"])


def test_recommendation_is_advisory_and_cautious_with_arabic():
    client = TestClient(create_app())
    df = pd.DataFrame({
        "العمر": [20, 30, 40, 50] * 25,
        "الدخل": np.linspace(100, 900, 100),
        "النتيجة": [0, 1] * 50,
    })
    csv = df.to_csv(index=False).encode("utf-8-sig")
    r = client.post("/api/recommend", files={"file": ("ar.csv", csv, "text/csv")})
    assert r.status_code == 200, r.text
    rec = r.json()
    assert rec["advisory"] is True
    assert rec["task"] == "classification"
    assert rec["target"] == "النتيجة"
    assert rec["confidence_label"] in ("medium", "high")

    unlabeled = pd.DataFrame(np.random.default_rng(6).normal(size=(150, 3)),
                             columns=["x1", "x2", "x3"])
    ru = client.post(
        "/api/recommend",
        files={"file": ("u.csv", unlabeled.to_csv(index=False).encode(), "text/csv")},
    ).json()
    assert ru["task"] == "clustering" and ru["target"] is None
    assert "could not identify" in ru["reason"].lower()


DEMO_CASES = [
    ("clean_numeric_classification.csv", "classification", "label"),
    ("regression.csv", "regression", "target"),
    ("mixed_categorical_classification.csv", "classification", "churn"),
    ("missing_values_regression.csv", "regression", "price"),
    ("arabic_columns_classification.csv", "classification", "النتيجة"),
    ("id_columns_classification.csv", "classification", "diagnosis"),
    ("duplicate_records.csv", "classification", "outcome"),
    ("binary_target_regression.csv", "regression", "outcome"),
]


@pytest.mark.parametrize("filename,task,target", DEMO_CASES)
def test_demo_fixtures_end_to_end(filename, task, target):
    client = TestClient(create_app())
    raw = (DEMO / filename).read_bytes()
    pv = client.post("/api/preview", files={"file": (filename, raw, "text/csv")})
    assert pv.status_code == 200, pv.text
    eda = client.post("/api/eda", files={"file": (filename, raw, "text/csv")},
                      data={"target": target})
    assert eda.status_code == 200, eda.text
    val = client.post(
        "/api/validate", files={"file": (filename, raw, "text/csv")},
        data={"mode": "supervised", "task": task, "target": target},
    )
    assert val.status_code == 200
    if filename == "missing_values_regression.csv":
        assert val.json()["ok"]
    res = client.post(
        "/api/analyze/supervised",
        files={"file": (filename, raw, "text/csv")},
        data={"task": task, "target": target},
    )
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["mode"] == "supervised"
    assert out["task"] == task
    if filename == "id_columns_classification.csv":
        dropped = [c["column"] for op in out["operations"]
                   if op["action"] == "drop_columns" for c in op["columns"]]
        assert "user_id" in dropped
    if filename == "arabic_columns_classification.csv":
        assert out["task"] == "classification"
    if filename == "binary_target_regression.csv":
        assert any(w["code"] == "binary_target_regression" for w in out["warnings"])


def test_unlabeled_fixture_and_validation_endpoints():
    client = TestClient(create_app())
    raw = (DEMO / "unlabeled_clustering.csv").read_bytes()
    val = client.post(
        "/api/validate", files={"file": ("u.csv", raw, "text/csv")},
        data={"mode": "unsupervised"},
    )
    assert val.status_code == 200 and val.json()["ok"]
    res = client.post(
        "/api/analyze/unsupervised",
        files={"file": ("u.csv", raw, "text/csv")},
        data={"language": "ar"},
    )
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["target"] is None and out["mode"] == "unsupervised"
    assert "تجميع" in out["explanation"]
