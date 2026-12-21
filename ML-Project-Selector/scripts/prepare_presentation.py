"""Copy source-backed TP2 evidence into the independently deployable deck."""
import csv
import json
import os
import shutil
from pathlib import Path

root = Path(__file__).resolve().parents[1]
coursework = Path(os.getenv("MLSELECTOR_TP2_DIR", "/home/ays/AI_Apps/ml_univ/tp2"))
with (coursework / "results/model_comparison.csv").open() as stream:
    rows = list(csv.DictReader(stream))
for row in rows:
    for key in row:
        if key != "Model":
            row[key] = float(row[key])
(root / "presentation/src/evidence.json").write_text(json.dumps(rows, indent=2) + "\n")
target = root / "presentation/public/figures"
target.mkdir(parents=True, exist_ok=True)
shutil.copy2(coursework / "plots/regularization/ridge_actual_vs_predicted.png", target)
shutil.copy2(coursework / "results/model_comparison.csv", target)
