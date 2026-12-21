import pytest

from mlselector.data import load_csv_dataset


def test_load_classification_csv_with_named_target_and_stable_fingerprint(tmp_path):
    path = tmp_path / "sample.csv"
    path.write_text("height,weight,label\n1,2,0\n2,3,1\n3,4,0\n4,5,1\n")
    ds = load_csv_dataset(path, task="classification", target="label")
    assert ds["X"].shape == (4, 2)
    assert ds["feature_names"] == ["height", "weight"]
    assert ds["y"].tolist() == [0, 1, 0, 1]
    assert load_csv_dataset(path, task="classification", target="label")["fingerprint"] == ds["fingerprint"]


@pytest.mark.parametrize("csv,task,target,message", [
    ("x,y\n1,2\n", "classification", "missing", "target"),
    ("x,label\n1,a\n2,b\n", "wrong", "label", "task"),
    ("x,label\n1,1\n2,1\n", "classification", "label", "at least two classes"),
    ("x,x\n1,2\n", "clustering", None, "duplicate"),
])
def test_rejects_invalid_csv_contract(tmp_path, csv, task, target, message):
    path = tmp_path / "bad.csv"
    path.write_text(csv)
    with pytest.raises(ValueError, match=message):
        load_csv_dataset(path, task=task, target=target)


def test_clustering_does_not_accept_a_target(tmp_path):
    path = tmp_path / "cluster.csv"
    path.write_text("x,z\n1,2\n2,3\n3,4\n")
    ds = load_csv_dataset(path, task="clustering")
    assert ds["y"] is None
    assert ds["X"].shape == (3, 2)


def test_categorical_features_are_preserved_for_pipeline_encoder(tmp_path):
    path = tmp_path / "categories.csv"
    path.write_text("color,value,label\nred,1,0\nblue,2,1\nred,3,0\nblue,4,1\n")
    dataset = load_csv_dataset(path, task="classification", target="label")
    assert dataset["feature_dtypes"]["color"] in {"object", "str"}


def test_large_input_is_bounded_before_full_read(tmp_path):
    path = tmp_path / "large.csv"
    path.write_text("x,target\n" + "1,2\n" * 12)
    with pytest.raises(ValueError, match="limits"):
        load_csv_dataset(path, task="regression", target="target", max_rows=10)


def test_missing_features_are_allowed_but_infinite_and_empty_columns_rejected(tmp_path):
    path = tmp_path / "missing.csv"
    path.write_text("x,target\n1,2\n,3\n4,5\n")
    assert load_csv_dataset(path, task="regression", target="target")["X"].shape == (3,1)
    path.write_text("x,target\ninf,2\n1,3\n4,5\n")
    with pytest.raises(ValueError, match="infinite"):
        load_csv_dataset(path, task="regression", target="target")
    path.write_text("x,target\n,2\n,3\n,5\n")
    with pytest.raises(ValueError, match="entirely missing"):
        load_csv_dataset(path, task="regression", target="target")
