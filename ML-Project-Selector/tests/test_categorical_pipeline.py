from pathlib import Path

import numpy as np
from sklearn.model_selection import cross_val_score

from mlselector.data import load_csv_dataset
from mlselector.registry import classification_specs
import pandas as pd


def test_categorical_columns_are_encoded_inside_cv_pipeline(tmp_path: Path):
    path = tmp_path / "mixed.csv"
    path.write_text("colour,amount,label\nred,1,0\nblue,2,1\nred,3,0\nblue,4,1\n"
                    "red,5,0\nblue,6,1\nred,7,0\nblue,8,1\n", encoding="utf-8")

    dataset = load_csv_dataset(path, task="classification", target="label")
    estimator = classification_specs()["logistic_regression"]["build"]()
    scores = cross_val_score(estimator, pd.DataFrame(dataset["X"], columns=dataset["feature_names"]), dataset["y"], cv=2)

    assert np.isfinite(scores).all()
    assert dataset["feature_dtypes"]["colour"] in {"object", "str"}
