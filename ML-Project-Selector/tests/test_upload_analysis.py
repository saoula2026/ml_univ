import io

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from mlselector.api import create_app
from mlselector.quick_evaluate import (
    analyze_supervised, analyze_table, analyze_unsupervised,
)


def _clf_df():
    rng = np.random.default_rng(0)
    n = 100
    X = rng.normal(size=(n, 3))
    df = pd.DataFrame(X, columns=["a", "b", "c"])
    df["target"] = (X[:, 0] + X[:, 1] > 0).astype(int)
    return df


def _reg_df():
    rng = np.random.default_rng(1)
    n = 120
    X = rng.normal(size=(n, 3))
    reg = pd.DataFrame(X, columns=["a", "b", "c"])
    reg["y"] = X[:, 0] * 2 + X[:, 1] + rng.normal(size=n) * 0.1
    return reg


def _clu_df():
    rng = np.random.default_rng(2)
    return pd.DataFrame(rng.normal(size=(120, 3)), columns=["x1", "x2", "x3"])


def test_explicit_supervised_and_unsupervised():
    clf = _clf_df()
    r = analyze_supervised(clf, target="target", task="classification")
    assert r["mode"] == "supervised"
    assert r["task"] == "classification"
    assert r["target"] == "target"
    assert r["winner"]["status"] == "ok"
    assert "f1_macro" in r["metrics"] and "accuracy" in r["metrics"]
    assert r["confidence_intervals"]["metrics"]
    assert r["guess"]["rule"] == "user_selected"
    assert r["explanation"]

    rr = analyze_supervised(_reg_df(), target="y", task="regression")
    assert rr["mode"] == "supervised"
    assert rr["task"] == "regression"
    assert {"rmse", "mae", "r2"} <= set(rr["metrics"])
    assert "rmse" in rr["confidence_intervals"]["metrics"]

    rc = analyze_unsupervised(_clu_df())
    assert rc["mode"] == "unsupervised"
    assert rc["task"] == "clustering"
    assert rc["target"] is None
    assert rc["guess"]["target"] is None
    assert rc["guess"]["rule"] == "user_selected"
    assert "silhouette" in rc["metrics"]
    assert "silhouette" in rc["confidence_intervals"]["metrics"]


def test_unsupervised_module_does_not_infer_target():
    # Even when a clear target column exists, unsupervised mode ignores it.
    clf = _clf_df()
    rc = analyze_unsupervised(clf)
    assert rc["task"] == "clustering"
    assert rc["target"] is None
    assert rc["guess"]["rule"] == "user_selected"
    assert rc["guess"]["candidates"] == []
    assert "target" not in rc["plots"]


def test_mode_and_task_are_required_explicitly():
    with pytest.raises(ValueError):
        analyze_table(_clf_df())
    with pytest.raises(ValueError):
        analyze_table(_clf_df(), task="classification")
    with pytest.raises(ValueError):
        analyze_supervised(_clf_df(), target="target", task="clustering")
    with pytest.raises(ValueError):
        analyze_supervised(_clf_df(), target="missing", task="classification")


def test_overrides_and_arabic_explanation():
    df = _clf_df()
    r = analyze_supervised(df, target="target", task="classification", language="ar")
    assert "اخترت مهمة تصنيف" in r["explanation"]
    rc = analyze_unsupervised(df, language="ar")
    assert "اخترت وضع التجميع" in rc["explanation"]


def test_api_preview_and_explicit_endpoints():
    client = TestClient(create_app())
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    df = _clf_df()
    csv = df.to_csv(index=False).encode()

    pv = client.post("/api/preview", files={"file": ("sample.csv", csv, "text/csv")})
    assert pv.status_code == 200, pv.text
    body = pv.json()
    assert body["file"]["rows_in_file"] == 100
    assert [c["name"] for c in body["columns"]] == ["a", "b", "c", "target"]
    assert len(body["head"]) == 10
    assert body["preview"]["total_rows"] == 100
    assert body["preview"]["omitted_rows"] == 80

    res = client.post(
        "/api/analyze/supervised",
        files={"file": ("sample.csv", csv, "text/csv")},
        data={"task": "classification", "target": "target", "language": "en"},
    )
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["mode"] == "supervised"
    assert out["task"] == "classification"
    assert out["metrics"]["f1_macro"] is not None
    assert out["file"]["name"] == "sample.csv"

    bad_task = client.post(
        "/api/analyze/supervised",
        files={"file": ("sample.csv", csv, "text/csv")},
        data={"task": "clustering", "target": "target"},
    )
    assert bad_task.status_code == 400
    bad_target = client.post(
        "/api/analyze/supervised",
        files={"file": ("sample.csv", csv, "text/csv")},
        data={"task": "classification", "target": "nope"},
    )
    assert bad_target.status_code == 400

    # Unsupervised endpoint takes no target; a clear target column is ignored.
    uns = client.post(
        "/api/analyze/unsupervised",
        files={"file": ("sample.csv", csv, "text/csv")},
        data={"language": "en"},
    )
    assert uns.status_code == 200, uns.text
    u = uns.json()
    assert u["mode"] == "unsupervised"
    assert u["target"] is None
    assert u["task"] == "clustering"

    # Legacy /api/analyze must not infer the mode.
    no_mode = client.post(
        "/api/analyze",
        files={"file": ("sample.csv", csv, "text/csv")},
    )
    assert no_mode.status_code == 422
    explicit = client.post(
        "/api/analyze",
        files={"file": ("sample.csv", csv, "text/csv")},
        data={"mode": "unsupervised"},
    )
    assert explicit.status_code == 200
    assert explicit.json()["task"] == "clustering"


def test_api_rejects_pickles_and_bad_csv():
    client = TestClient(create_app())
    pickle_bytes = b"\x80\x04\x95\x00\x00\x00\x00\x00\x00\x00\x00."
    res = client.post(
        "/api/preview",
        files={"file": ("model.pkl", pickle_bytes, "application/octet-stream")},
    )
    assert res.status_code == 400
    assert "CSV" in res.json()["detail"]

    joblib_res = client.post(
        "/api/analyze/supervised",
        files={"file": ("model.joblib", pickle_bytes, "application/octet-stream")},
        data={"task": "classification", "target": "target"},
    )
    assert joblib_res.status_code == 400

    binary = client.post(
        "/api/preview",
        files={"file": ("data.csv", b"a,b\x00\x01\n1,2\n", "text/csv")},
    )
    assert binary.status_code == 400

    empty = client.post(
        "/api/preview",
        files={"file": ("empty.csv", b"", "text/csv")},
    )
    assert empty.status_code == 400

    malformed = client.post(
        "/api/preview",
        files={"file": ("bad.csv", b"a,b\n", "text/csv")},
    )
    assert malformed.status_code == 400
