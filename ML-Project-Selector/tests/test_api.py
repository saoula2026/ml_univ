from fastapi.testclient import TestClient

from mlselector.api import create_app


def test_health_summary_profile_and_evidence_gate(tmp_path):
    client = TestClient(create_app(tmp_path / "api.sqlite"))
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/summary").json()["n_records"] == 0
    response = client.post("/api/datasets/profile", json={
        "dataset_key": "demo", "task": "classification", "X": [[0, 1], [1, 0], [2, 1], [3, 0]],
        "y": [0, 1, 0, 1], "feature_names": ["a", "b"],
    })
    assert response.status_code == 200
    assert response.json()["profile"]["n_samples"] == 4
    recommendation = client.post("/api/selector/recommend", json={"profile": response.json()["profile"]})
    assert recommendation.status_code == 200
    assert recommendation.json()["status"] == "insufficient_evidence"
    assert recommendation.json()["recommendations"] == []


def test_profile_validation_and_experiment_filter(tmp_path):
    client = TestClient(create_app(tmp_path / "api.sqlite"))
    bad = client.post("/api/datasets/profile", json={"task": "classification", "X": [[1]], "y": []})
    assert bad.status_code == 422
    assert client.get("/api/experiments?task=clustering").json() == {"records": []}


def test_selector_train_does_not_create_fake_model(tmp_path):
    client = TestClient(create_app(tmp_path / "api.sqlite"))
    result = client.post("/api/selector/train", json={}).json()
    assert result["status"] == "insufficient_evidence"
    assert result["distinct_datasets"] == 0


def test_csv_preview_start_results_report_and_plot(tmp_path, monkeypatch):
    monkeypatch.setenv("MLSELECTOR_UPLOAD_DIR", str(tmp_path / "uploads"))
    app = create_app(tmp_path / "api.sqlite")
    app.state.jobs.run_inline = True
    client = TestClient(app)
    content = "x,target\n" + "".join(f"{i},{i*2}\n" for i in range(40))
    result = client.post("/api/jobs", files={"file": ("demo.csv", content, "text/csv")},
                         data={"task": "regression", "target": "target", "models": "multiple_linear"})
    assert result.status_code == 201
    job = result.json()
    assert job["status"] == "ready"
    base = f"/api/jobs/{job['job_id']}"
    prof = client.get(base + "/profile").json()["profile"]
    assert prof["n_samples"] == 40
    assert prof["feature_stats"][0]["name"] == "x"
    assert client.get(base + "/models").json()["selected_models"] == ["multiple_linear"]
    assert client.post(base + "/start").json()["status"] == "succeeded"
    results = client.get(base + "/results").json()
    assert results["records"][0]["status"] == "ok"
    assert "Benchmark report" in client.get(base + "/report").text
    plots = client.get(base + "/plots").json()["plots"]
    assert client.get(plots[0]["url"]).headers["content-type"] == "image/png"
    assert client.post(base + "/start").status_code == 409
    assert client.get("/api/jobs/absent/results").status_code == 404
    invalid_csv = client.post("/api/jobs", files={"file": ("bad.csv", "x,target\n" + "".join(f"{i},{i}\n" for i in range(30)), "text/csv")}, data={"task":"regression","target":"absent"})
    assert invalid_csv.status_code == 422
    assert client.get(base + "/plots/999").status_code == 404
    invalid = client.post("/api/jobs", files={"file": ("bad.csv", content, "text/csv")},
                          data={"task": "regression", "target": "absent"})
    assert invalid.status_code == 422
