import io

from mlselector.jobs import JobManager
from mlselector.store import Store


def test_job_manager_runs_csv_regression_and_persists_results(tmp_path):
    store = Store(tmp_path / "jobs.sqlite")
    store.initialize()
    manager = JobManager(store, tmp_path / "uploads", max_upload_bytes=10000, run_inline=True)
    csv_bytes = b"x1,x2,target\n" + b"".join(f"{i},{i % 7},{2*i + i%7}\n".encode() for i in range(1, 61))
    job = manager.create_job(io.BytesIO(csv_bytes), "fixture.csv", task="regression", target="target",
                             models=["multiple_linear", "ridge", "lasso"])
    assert job["status"] == "succeeded"
    results = manager.results(job["job_id"])
    assert len(results["records"]) == 3
    assert sum("metrics_holdout" in record for record in results["records"]) == 1
    assert all("metrics_holdout" not in record or record["holdout_role"] == "final_selected_model"
               for record in results["records"])
    assert results["top3"]


def test_upload_size_is_bounded(tmp_path):
    store = Store(tmp_path / "jobs.sqlite")
    store.initialize()
    manager = JobManager(store, tmp_path / "uploads", max_upload_bytes=8, run_inline=True)
    try:
        manager.create_job(io.BytesIO(b"a,b\n1,2\n3,4\n"), "large.csv", task="clustering")
    except ValueError as exc:
        assert "size" in str(exc).lower()
    else:
        raise AssertionError("oversize upload must fail")


def test_preview_requires_explicit_start_and_invalid_input_creates_no_job(tmp_path):
    import pytest
    store = Store(tmp_path / "jobs.sqlite")
    store.initialize()
    manager = JobManager(store, tmp_path / "uploads", run_inline=True)
    content = b"x,target\n" + b"".join(f"{i},{i*2}\n".encode() for i in range(30))
    job = manager.create_job(io.BytesIO(content), "demo.csv", task="regression", target="target",
                             models=["multiple_linear"], auto_start=False)
    assert job["status"] == "ready"
    assert manager.profile(job["job_id"])["n_samples"] == 30
    assert manager.start_job(job["job_id"])["status"] == "succeeded"
    with pytest.raises(ValueError, match="already"):
        manager.start_job(job["job_id"])
    with pytest.raises(ValueError, match="target"):
        manager.create_job(io.BytesIO(content), "bad.csv", task="regression", target="absent")


def test_ranking_uses_training_cv_not_holdout():
    from mlselector.export import add_ranking
    records = [{"dataset_key": "d", "task": "regression", "status": "ok", "experiment_id": str(i),
                "primary_score": holdout, "cv_primary": {"mean": cv}}
               for i, (holdout, cv) in enumerate([(1., 9.), (5., 2.)])]
    assert add_ranking(records)["d"] == ["1", "0"]


def test_job_profile_captures_missingness_and_target_summary(tmp_path):
    store = Store(tmp_path / "jobs.sqlite")
    store.initialize()
    manager = JobManager(store, tmp_path / "uploads", run_inline=True)
    content = b"x,target\n1,2\n,4\n3,6\n4,8\n5,10\n6,12\n7,14\n8,16\n9,18\n10,20\n11,22\n12,24\n13,26\n14,28\n15,30\n16,32\n17,34\n18,36\n19,38\n20,40\n"
    job = manager.create_job(io.BytesIO(content), "missing.csv", task="regression", target="target",
                             models=["multiple_linear"], auto_start=False)
    profile = manager.profile(job["job_id"])
    assert profile["missing_rate"] > 0
    assert profile["regression"]["target"]["min"] == 2


def test_ineligible_feature_specific_model_is_filtered(tmp_path):
    store = Store(tmp_path / "jobs.sqlite")
    store.initialize()
    manager = JobManager(store, tmp_path / "uploads", run_inline=True)
    content = b"x1,x2,target\n" + b"".join(f"{i},{i%3},{2*i}\n".encode() for i in range(30))
    job = manager.create_job(io.BytesIO(content), "without_bmi.csv", task="regression", target="target",
                             auto_start=False)
    assert "simple_bmi" not in job["models"]
    assert "simple_bmi" not in job["eligible_models"]
