#!/usr/bin/env python3
"""Collect the OpenML meta-dataset (resumable, real downloads only)."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from mlselector.meta_collection import collect  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", default=str(ROOT / "data/meta/manifest_raw.json"))
    ap.add_argument("--out", default=str(ROOT / "data/meta"))
    ap.add_argument("--max-rows", type=int, default=3000)
    ap.add_argument("--max-features", type=int, default=40)
    ap.add_argument("--label-rows", type=int, default=1500)
    ap.add_argument("--folds", type=int, default=3)
    ap.add_argument("--limit-per-task", type=int, default=None)
    args = ap.parse_args()
    summary = collect(args.manifest, args.out, max_rows=args.max_rows,
                      max_features=args.max_features, label_rows=args.label_rows,
                      folds=args.folds, limit_per_task=args.limit_per_task)
    print(json.dumps({k: v for k, v in summary.items() if k != "failures"}, indent=2))
    if summary["failures"]:
        print("failures:", json.dumps(summary["failures"], indent=2))


if __name__ == "__main__":
    main()
