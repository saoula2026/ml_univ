"""Optional real-world CSV fixtures (permissive/public, non-TP, non-training).

Sources and licences are recorded in ``fixtures/external/README.md``. Each
test skips if its fixture is absent so the repository can be used without the
bulky optional files.
"""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from mlselector.api import create_app

FIXTURES = Path(__file__).parent / "fixtures" / "external"


def _path(name: str) -> Path:
    p = FIXTURES / name
    if not p.exists():
        pytest.skip(f"optional external fixture missing: {name}")
    return p


@pytest.fixture(scope="module")
def client():
    return TestClient(create_app())


@pytest.mark.parametrize(
    "name, rows, cols, first_cols",
    [
        ("penguins.csv", 344, 8, ["species", "island", "bill_length_mm"]),
        ("winequality-red.csv", 1599, 12, ["fixed acidity", "volatile acidity"]),
        ("bank.csv", 4521, 17, ["age", "job", "marital"]),
        ("Absenteeism_at_work.csv", 740, 21, ["ID", "Reason for absence"]),
        (
            "risk_factors_cervical_cancer.csv",
            858,
            36,
            ["Age", "Number of sexual partners"],
        ),
    ],
)
def test_preview_external_fixture(client, name, rows, cols, first_cols):
    with _path(name).open("rb") as fh:
        r = client.post(
            "/api/preview",
            files={"file": (name, fh, "text/csv")},
        )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["file"]["rows_in_file"] == rows
    assert body["file"]["columns_in_file"] == cols
    names = [c["name"] for c in body["columns"]]
    assert names[: len(first_cols)] == first_cols
    assert len(body["head"]) == 10
    assert body["preview"]["total_rows"] == rows
    assert body["preview"]["total_columns"] == cols


def test_messy_values_are_profiled_honestly(client):
    with _path("penguins.csv").open("rb") as fh:
        body = client.post("/api/preview", files={"file": ("penguins.csv", fh)}).json()
    by_name = {c["name"]: c for c in body["columns"]}
    assert by_name["sex"]["missing"] > 0
    assert by_name["species"]["unique"] == 3

    with _path("risk_factors_cervical_cancer.csv").open("rb") as fh:
        cerv = client.post(
            "/api/preview",
            files={"file": ("risk_factors_cervical_cancer.csv", fh)},
        ).json()
    c = {col["name"]: col for col in cerv["columns"]}
    # "?" is now explicitly recognized as a missing-value token; the
    # conversion is reported instead of leaving a hidden literal category.
    assert c["STDs: Time since first diagnosis"]["numeric"] is False
    assert c["STDs: Time since first diagnosis"]["missing"] > 0
    assert any(w["code"] == "missing_tokens_converted" for w in cerv["preview"]["parse"]["warnings"])


def test_supervised_classification_on_mixed_fixture(client):
    with _path("penguins.csv").open("rb") as fh:
        r = client.post(
            "/api/analyze/supervised",
            files={"file": ("penguins.csv", fh, "text/csv")},
            data={"task": "classification", "target": "species", "language": "en"},
        )
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["mode"] == "supervised"
    assert out["task"] == "classification"
    assert out["target"] == "species"
    assert out["winner"]["status"] == "ok"
    assert 0.0 <= out["metrics"]["f1_macro"] <= 1.0
    assert "f1_macro" in out["confidence_intervals"]["metrics"]
    assert out["model"]["source"] == "baseline"
    assert len(out["ranking"]) >= 1


def test_supervised_regression_on_semicolon_fixture(client):
    with _path("winequality-red.csv").open("rb") as fh:
        r = client.post(
            "/api/analyze/supervised",
            files={"file": ("winequality-red.csv", fh, "text/csv")},
            data={"task": "regression", "target": "quality", "language": "ar"},
        )
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["mode"] == "supervised"
    assert out["task"] == "regression"
    assert out["metrics"]["rmse"] >= 0
    assert "rmse" in out["confidence_intervals"]["metrics"]
    assert out["model"]["source"] == "learned"
    assert "اخترت مهمة انحدار" in out["explanation"]


def test_unsupervised_ignores_a_clear_target_fixture(client):
    with _path("penguins.csv").open("rb") as fh:
        r = client.post(
            "/api/analyze/unsupervised",
            files={"file": ("penguins.csv", fh, "text/csv")},
            data={"language": "en"},
        )
    # Mixed string columns may still be handled by the unsupervised prep; if
    # the table is rejected, it must be a typed 4xx error, never a silent
    # target-inferred supervised run.
    if r.status_code == 200:
        out = r.json()
        assert out["mode"] == "unsupervised"
        assert out["task"] == "clustering"
        assert out["target"] is None
        assert out["guess"]["rule"] == "user_selected"
    else:
        assert 400 <= r.status_code < 500
        assert "target" not in r.json().get("detail", "").lower() or "mode" in r.json().get("detail", "").lower()
