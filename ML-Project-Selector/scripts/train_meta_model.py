#!/usr/bin/env python3
"""Train/evaluate the meta-selector and save a versioned bundle."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from mlselector.meta_model import (  # noqa: E402
    MODEL_VERSION, evaluate_selector, fit_bundle, load_examples, save_bundle,
)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--examples", default=str(ROOT / "data/meta/meta_examples.json"))
    ap.add_argument("--out", default=str(ROOT / "models" / "meta_selector_v1.joblib"))
    ap.add_argument("--metrics-out", default=str(ROOT / "models" / "meta_selector_v1.json"))
    args = ap.parse_args()

    rows, raw = load_examples(args.examples)
    evaluation = evaluate_selector(rows)
    bundle = fit_bundle(rows, evaluation=evaluation)
    save_bundle(bundle, args.out)
    payload = {
        "model_version": MODEL_VERSION,
        "bundle_path": str(Path(args.out).relative_to(ROOT)),
        "metadata": bundle["metadata"],
        "evaluation": evaluation,
        "baselines": bundle["baselines"],
        "feature_importances": bundle["feature_importances"],
        "n_examples": len(raw),
    }
    Path(args.metrics_out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.metrics_out).write_text(json.dumps(payload, indent=2))
    summary = {
        "model_version": MODEL_VERSION,
        "n_datasets": evaluation["n_datasets"],
        "task_detection": {
            "n": evaluation["task_detection"]["n_datasets"],
            "accuracy": evaluation["task_detection"]["accuracy"],
        },
        "classification": {
            k: v for k, v in evaluation["algorithm_choice"]["classification"].items()
            if k not in ("per_dataset",)
        },
        "regression": {
            k: v for k, v in evaluation["algorithm_choice"]["regression"].items()
            if k not in ("per_dataset",)
        },
    }
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
