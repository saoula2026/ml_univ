import json

from mlselector.store import Store


def sample_export():
    return {"records": [
        {"experiment_id": "e1", "dataset_key": "iris", "task": "classification", "status": "ok",
         "primary_score": 0.9, "model": {"key": "knn"}},
        {"dataset_key": "broken"},
    ]}


def test_import_is_idempotent_and_reports_rejected_records(tmp_path):
    export = tmp_path / "export.json"
    export.write_text(json.dumps(sample_export()))
    store = Store(tmp_path / "db.sqlite")
    store.initialize()
    first = store.import_export(export)
    second = store.import_export(export)
    assert first == {"imported": 1, "skipped": 0, "rejected": 1, "rejected_ids": ["unknown"]}
    assert second["imported"] == 0
    assert second["skipped"] == 1
    assert store.summary()["n_records"] == 1
    assert store.list_experiments()[0]["experiment_id"] == "e1"


def test_profile_upsert_by_fingerprint_and_experiment_filters(tmp_path):
    store = Store(tmp_path / "db.sqlite")
    store.initialize()
    store.import_records(sample_export()["records"][:1])
    store.upsert_profile({"dataset_key": "iris", "task": "classification", "n_samples": 10}, "fp1")
    store.upsert_profile({"dataset_key": "iris", "task": "classification", "n_samples": 11}, "fp1")
    assert store.list_profiles()[0]["n_samples"] == 11
    assert len(store.list_experiments(dataset_key="iris", task="classification")) == 1
    assert store.summary()["n_ok"] == 1
