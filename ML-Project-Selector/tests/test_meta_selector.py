from mlselector.meta_selector import grouped_dataset_splits, recommend, selector_readiness


def records_for(keys):
    return [
        {"dataset_key": key, "status": "ok", "model": {"key": "m"}, "primary_score": 0.5}
        for key in keys
    ]


def test_counts_distinct_datasets_and_reports_insufficient_evidence():
    result = selector_readiness(records_for(["iris", "iris", "wine"]), minimum_datasets=3)
    assert result["status"] == "insufficient_evidence"
    assert result["distinct_datasets"] == 2
    assert "3" in result["reason"]


def test_grouped_splits_never_leak_a_dataset_between_partitions():
    keys = ["a", "a", "b", "b", "c", "c", "d", "d"]
    splits = grouped_dataset_splits(keys, n_splits=2)
    assert len(splits) == 2
    for train, test in splits:
        assert set(keys[i] for i in train).isdisjoint(keys[i] for i in test)


def test_recommendation_is_explicitly_unavailable_for_small_corpus():
    result = recommend({"task": "classification"}, records_for(["iris", "wine"]))
    assert result["status"] == "insufficient_evidence"
    assert result["distinct_datasets"] == 2
    assert result["validation"] == "grouped_by_dataset"
    assert result["recommendations"] == []


def test_clustering_ground_truth_does_not_change_readiness():
    records = records_for(["iris-clustering", "wine-clustering"])
    profile = {"task": "clustering", "clustering": {"known_ground_truth_classes_not_used_for_selection": 99}}
    result = recommend(profile, records)
    assert result["status"] == "insufficient_evidence"
    assert result["distinct_datasets"] == 2
