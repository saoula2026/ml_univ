"""Export only TP2 training RMSE; never publish test evidence."""
import csv
import json
import os
from pathlib import Path

LABELS = {
    "1. Simple Linear Regression (BMI)": "Linear · BMI",
    "2. Multiple Linear Regression (OLS)": "OLS",
    "3. Polynomial Regression (Degree 2, OLS)": "Polynomial OLS",
    "4. Ridge Regression (L2, alpha=20.0)": "Ridge",
    "5. Lasso Regression (L1, alpha=2.0)": "Lasso",
    "6. Polynomial Ridge (Degree 2 + L2, alpha=100.0)": "Polynomial Ridge",
    "7. Polynomial Lasso (Degree 2 + L1, alpha=4.0)": "Polynomial Lasso",
}


def prepare(coursework: Path, presentation: Path) -> None:
    with (coursework / "results/model_comparison.csv").open() as stream:
        rows = [[LABELS.get(row["Model"], row["Model"]), float(row["Train RMSE"])]
                for row in csv.DictReader(stream)]
    target = presentation / "src/training.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(rows, indent=2) + "\n")


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    coursework = Path(os.getenv("MLSELECTOR_TP2_DIR", "/home/ays/AI_Apps/ml_univ/tp2"))
    prepare(coursework, root / "presentation")
