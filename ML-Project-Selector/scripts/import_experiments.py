from __future__ import annotations

import argparse
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from mlselector.store import Store


def main() -> None:
    parser = argparse.ArgumentParser(description="Import an experiment JSON export into SQLite")
    parser.add_argument("--export", type=Path, default=Path("presentation/src/data/generated/experiments.json"))
    parser.add_argument("--db", type=Path, default=Path("runtime-data/mlselector.sqlite3"))
    args = parser.parse_args()
    store = Store(args.db)
    store.initialize()
    print(store.import_export(args.export))


if __name__ == "__main__":
    main()
