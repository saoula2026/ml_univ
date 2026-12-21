"""SQLite persistence for dataset profiles and immutable experiment history."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path


class Store:
    def __init__(self, db_path: str | Path):
        self.db_path = str(db_path)

    def _connect(self):
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(self.db_path)
        con.row_factory = sqlite3.Row
        return con

    def initialize(self) -> None:
        with self._connect() as con:
            con.executescript("""
                PRAGMA user_version = 2;
                CREATE TABLE IF NOT EXISTS experiments (
                    experiment_id TEXT PRIMARY KEY, dataset_key TEXT NOT NULL,
                    task TEXT NOT NULL, status TEXT NOT NULL, payload TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS profiles (
                    fingerprint TEXT PRIMARY KEY, dataset_key TEXT NOT NULL,
                    task TEXT NOT NULL, payload TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS selector_evaluations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS jobs (
                    job_id TEXT PRIMARY KEY, status TEXT NOT NULL, task TEXT NOT NULL,
                    payload TEXT NOT NULL, results TEXT, error TEXT
                );
            """)

    def import_records(self, records: list[dict]) -> dict:
        imported = skipped = rejected = 0
        rejected_ids: list[str] = []
        with self._connect() as con:
            for rec in records:
                exp_id = str(rec.get("experiment_id", "unknown"))
                if not all(rec.get(k) is not None for k in ("experiment_id", "dataset_key", "task", "status")):
                    rejected += 1
                    rejected_ids.append(exp_id)
                    continue
                exists = con.execute("SELECT 1 FROM experiments WHERE experiment_id=?", (exp_id,)).fetchone()
                if exists:
                    skipped += 1
                    continue
                con.execute("INSERT INTO experiments VALUES (?, ?, ?, ?, ?)",
                            (exp_id, rec["dataset_key"], rec["task"], rec["status"], json.dumps(rec)))
                imported += 1
        return {"imported": imported, "skipped": skipped, "rejected": rejected, "rejected_ids": rejected_ids}

    def import_export(self, path: str | Path) -> dict:
        return self.import_records(json.loads(Path(path).read_text()).get("records", []))

    def upsert_profile(self, profile: dict, fingerprint: str) -> None:
        with self._connect() as con:
            con.execute("INSERT INTO profiles VALUES (?, ?, ?, ?) ON CONFLICT(fingerprint) DO UPDATE SET payload=excluded.payload",
                        (fingerprint, profile["dataset_key"], profile["task"], json.dumps(profile)))

    def list_profiles(self) -> list[dict]:
        with self._connect() as con:
            return [json.loads(row["payload"]) for row in con.execute("SELECT payload FROM profiles ORDER BY dataset_key")]

    def list_experiments(self, dataset_key: str | None = None, task: str | None = None) -> list[dict]:
        sql, args = "SELECT payload FROM experiments WHERE 1=1", []
        if dataset_key:
            sql += " AND dataset_key=?"; args.append(dataset_key)
        if task:
            sql += " AND task=?"; args.append(task)
        sql += " ORDER BY experiment_id"
        with self._connect() as con:
            return [json.loads(row["payload"]) for row in con.execute(sql, args)]

    def summary(self) -> dict:
        records = self.list_experiments()
        return {"n_records": len(records), "n_ok": sum(r.get("status") == "ok" for r in records),
                "distinct_datasets": len({r.get("dataset_key") for r in records}),
                "selector_status": "insufficient_evidence"}

    def save_selector_evaluation(self, payload: dict) -> None:
        with self._connect() as con:
            con.execute("INSERT INTO selector_evaluations(payload) VALUES (?)", (json.dumps(payload),))

    def save_job(self, job: dict) -> None:
        with self._connect() as con:
            con.execute("INSERT INTO jobs VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(job_id) DO UPDATE SET status=excluded.status,payload=excluded.payload,results=excluded.results,error=excluded.error",
                        (job["job_id"], job["status"], job["task"], json.dumps(job),
                         None if job.get("results") is None else json.dumps(job["results"]), job.get("error")))

    def get_job(self, job_id: str) -> dict | None:
        with self._connect() as con:
            row = con.execute("SELECT payload,results,error FROM jobs WHERE job_id=?", (job_id,)).fetchone()
        if row is None:
            return None
        job = json.loads(row["payload"])
        job["results"] = None if row["results"] is None else json.loads(row["results"])
        job["error"] = row["error"]
        return job

    def save_records(self, records: list[dict]) -> None:
        self.import_records(records)
