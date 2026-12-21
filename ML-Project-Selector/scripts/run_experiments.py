#!/usr/bin/env python3
"""Generate real experiment records -> presentation export JSON.
Usage: python scripts/run_experiments.py [--datasets breast_cancer diabetes ...]"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from mlselector.export import write_export
from mlselector.reporting import write_reports

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "presentation" / "src" / "data" / "generated" / "experiments.json"
REPORTS_DIR = ROOT / "experiments" / "reports"


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--datasets", nargs="*", default=None,
                   help="subset of: breast_cancer iris_clf diabetes iris_clust wine_clust")
    p.add_argument("--out", default=str(DEFAULT_OUT))
    args = p.parse_args()
    data = write_export(Path(args.out), args.datasets)
    reports = write_reports(data, REPORTS_DIR)
    print(f"Wrote {args.out}: {data['n_ok']}/{data['n_records']} records ok, "
          f"generated_at={data['generated_at']}")
    print(f"Wrote {len(reports)} generated reports to {REPORTS_DIR}")


if __name__ == "__main__":
    main()
