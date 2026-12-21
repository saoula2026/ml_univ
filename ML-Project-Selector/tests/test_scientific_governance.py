import numpy as np

from mlselector.registry import classification_specs, regression_specs
from mlselector.runner import run_regression


def test_only_cv_winner_receives_holdout_metrics():
    X = np.column_stack([np.arange(60), np.sin(np.arange(60) / 3)])
    y = X[:, 0] * 0.3 + X[:, 1]
    dataset = {"key": "governance", "label": "governance", "task": "regression",
               "X": X, "y": y, "y_labels": None,
               "feature_names": ["x1", "x2"], "fingerprint": "governance",
               "n_samples": len(y), "n_features": 2, "target_name": "target"}

    records = [run_regression(dataset, key) for key in ("multiple_linear", "ridge", "lasso")]

    assert all(r["cv_primary"] is not None for r in records)
    winner = min(records, key=lambda r: r["cv_primary"]["mean"])
    holdout_records = [r for r in records if r.get("metrics_holdout") is not None]
    assert [r["experiment_id"] for r in holdout_records] == [winner["experiment_id"]]


def test_each_meaningful_supervised_model_has_a_governed_search():
    specs = {**classification_specs(), **regression_specs()}
    expected = {"logistic_regression", "poly_logistic_regression", "perceptron", "mlp",
                "decision_tree_entropy", "decision_tree_gini", "knn", "linear_svm",
                "rbf_svm", "random_forest", "ridge", "lasso", "poly_ridge", "poly_lasso"}
    assert expected <= specs.keys()
    assert all(specs[key].get("param_grid") for key in expected)


def test_supervised_leaderboard_ranks_only_cv_evidence():
    from mlselector.export import add_ranking

    records = [
        {"dataset_key": "d", "task": "regression", "experiment_id": "cv", "status": "ok",
         "primary_score": 100.0, "cv_primary": {"mean": 5.0}},
        {"dataset_key": "d", "task": "regression", "experiment_id": "holdout", "status": "ok",
         "primary_score": 1.0, "cv_primary": {"mean": 6.0}},
    ]
    ranking = add_ranking(records)
    assert ranking["d"][0] == "cv"

