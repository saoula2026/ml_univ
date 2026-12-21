import numpy as np

from mlselector.data import load_dataset
from mlselector.registry import classification_specs, regression_specs
from mlselector.runner import run_clustering, run_regression
from mlselector.export import validate_record


def test_datasets_real_shapes():
    assert load_dataset("breast_cancer")["X"].shape == (569, 30)
    assert load_dataset("diabetes")["X"].shape == (442, 10)
    assert load_dataset("wine_clust")["X"].shape == (178, 13)


def test_registry_matches_coursework():
    assert len(classification_specs()) == 11
    assert len(regression_specs()) == 7  # TP2 model 1 (simple BMI) included
    assert classification_specs()["knn"]["scale"] is True
    assert classification_specs()["random_forest"]["scale"] is False
    assert classification_specs()["gaussian_nb"]["scale"] is False


def test_clustering_record_valid_and_real():
    rec = run_clustering("iris_clust", "kmeans")
    validate_record(rec)
    assert rec["status"] == "ok"
    m = rec["metrics_holdout"]
    assert -1.0 <= m["silhouette"] <= 1.0
    assert sum(m["cluster_sizes"].values()) == 150


def test_cluster_metrics_excludes_dbscan_noise():
    from mlselector.runner import _cluster_metrics
    X = np.array([[0., 0.], [0., 1.], [8., 8.], [8., 9.], [50., 50.]])
    metrics = _cluster_metrics(X, np.array([0, 0, 1, 1, -1]))
    assert metrics["n_clusters"] == 2
    assert metrics["noise_count"] == 1
    assert metrics["cluster_sizes"]["-1"] == 1


def test_regression_record_valid():
    rec = run_regression("diabetes", "ridge")
    validate_record(rec)
    assert rec["status"] == "ok"
    assert rec["metrics_holdout"]["rmse"] > 0
    assert "alpha" in rec["model"]["hyperparameters"]


def test_profiling_evidence():
    from mlselector.profiling import profile_dataset, compact_meta
    bc = profile_dataset(load_dataset("breast_cancer"))
    assert bc["missing_rate"] == 0.0 and bc["duplicate_rows"] == 0
    assert sum(bc["classification"]["class_counts"].values()) == 569
    assert bc["classification"]["stratification_feasible_5fold"] is True
    assert bc["top_feature_correlations"], "expected correlation evidence"
    dia = profile_dataset(load_dataset("diabetes"))
    assert "target" in dia["regression"]
    assert dia["regression"]["top_feature_target_correlations"]
    meta = compact_meta(bc)
    assert meta["missing_rate"] == 0.0 and meta["n_classes"] == 2


def test_simple_bmi_regression():
    assert load_dataset("diabetes")["feature_names"][2] == "bmi"
    rec = run_regression("diabetes", "simple_bmi")
    validate_record(rec)
    assert rec["status"] == "ok"
    assert rec["search_space"] == {}  # fixed educational baseline
    assert "select_bmi_only" in rec["preprocessing"]["steps"]
    assert rec["cv_primary"]["metric"] == "rmse"


def test_kmeans_sweep_has_inertia_elbow():
    rec = run_clustering("iris_clust", "kmeans")
    sweep = rec["parameter_sweep"]
    assert all("inertia" in s and "silhouette" in s for s in sweep)
    inertias = [s["inertia"] for s in sorted(sweep, key=lambda s: s["k"])]
    assert inertias == sorted(inertias, reverse=True), "inertia must decrease with k"


def test_backend_ranking_and_ties():
    from mlselector.export import add_ranking
    fake = [
        {"dataset_key": "d", "task": "classification", "status": "ok",
         "primary_score": 0.90, "experiment_id": "a"},
        {"dataset_key": "d", "task": "classification", "status": "ok",
         "primary_score": 0.905, "experiment_id": "b"},
        {"dataset_key": "d", "task": "classification", "status": "failed",
         "primary_score": None, "experiment_id": "c"},
    ]
    top3 = add_ranking(fake)
    by_id = {r["experiment_id"]: r for r in fake}
    assert by_id["b"]["rank"] == 1 and by_id["a"]["rank"] == 2
    assert by_id["a"]["tied_with_best"] is True  # within 0.01 tolerance
    assert by_id["c"]["rank"] is None
    assert top3["d"] == ["b", "a"]


def test_no_leakage_structure():
    # Scaler must be INSIDE the pipeline (fitted per fold), never pre-fitted.
    pipe = classification_specs()["knn"]["build"]()
    steps = [n for n, _ in pipe.steps]
    assert steps.index("scaler") < steps.index("model")
    assert "imputer" in steps
