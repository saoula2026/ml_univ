"""Small local benchmark job manager with persisted terminal states."""
from __future__ import annotations

import threading
import io
from concurrent.futures import ThreadPoolExecutor
import uuid
from datetime import datetime, timezone
from pathlib import Path

from .data import load_csv_dataset, infer_csv_decisions
from .export import add_ranking
from .registry import classification_specs, regression_specs
from .runner import run_classification, run_regression, run_clustering
from .profiling import profile_dataset
from .store import Store


class JobManager:
    def __init__(self, store: Store, upload_dir: str | Path, *, max_upload_bytes: int = 10_000_000,
                 run_inline: bool = False):
        self.store = store
        self.upload_dir = Path(upload_dir)
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        self.max_upload_bytes = max_upload_bytes
        self.run_inline = run_inline
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="benchmark")
        self._lock = threading.Lock()

    def create_job(self, source, filename: str, *, task: str | None = None, target: str | None = None,
                   models: list[str] | None = None, exclude_columns: list[str] | None = None,
                   auto_start: bool = True) -> dict:
        payload = source.read(self.max_upload_bytes + 1)
        if len(payload) > self.max_upload_bytes:
            raise ValueError(f"CSV exceeds upload size limit ({self.max_upload_bytes} bytes)")
        if not filename.lower().endswith(".csv"):
            raise ValueError("upload must be a .csv file")
        decisions = infer_csv_decisions(io.BytesIO(payload)) if task is None else None
        task = task or decisions["task"]["value"]
        target = target if target is not None else (decisions["target"]["value"] if decisions else None)
        excluded = exclude_columns if exclude_columns is not None else (decisions["exclude_columns"]["value"] if decisions else [])
        if decisions and decisions["clarifying_question"]:
            raise ValueError(decisions["clarifying_question"])
        ds = load_csv_dataset(io.BytesIO(payload), task=task, target=target,
                              exclude_columns=excluded or [])
        if ds["n_samples"] < 20:
            raise ValueError("At least 20 rows are required for the fixed 5-fold / 20% holdout protocol")
        if task == "clustering" and ds["n_samples"] > 2000:
            raise ValueError("Clustering is limited to 2000 rows for local pairwise computations")
        if task == "classification":
            import numpy as np
            from sklearn.model_selection import train_test_split
            train_y, _ = train_test_split(ds["y"], test_size=.2, stratify=ds["y"], random_state=42)
            if len(train_y) < 25 or np.unique(train_y, return_counts=True)[1].min() < 5:
                raise ValueError("Each class must have at least 5 training examples for stratified CV")
        if task == "regression" and len(ds["y"]) * .8 < 5:
            raise ValueError("At least 25 rows are required for 5-fold training CV")
        specs = classification_specs() if task == "classification" else regression_specs() if task == "regression" else {"kmeans": {}, "agglomerative": {}, "dbscan": {}}
        eligible = list(specs)
        if task == "regression" and (ds["n_features"] < 3 or ds["feature_names"][2] != "bmi"):
            eligible.remove("simple_bmi")
        if models and set(models) - set(eligible):
            raise ValueError(f"models not eligible for this dataset: {sorted(set(models) - set(eligible))}")
        selected = models or eligible
        if ds["n_features"] > 30 and any(m.startswith("poly") for m in selected):
            raise ValueError("Polynomial candidates are limited to 30 features; select non-polynomial models")
        if task == "clustering" and ds["n_samples"] < 8:
            raise ValueError("At least 8 rows are required for the clustering sweep (k=2..7)")
        if task == "clustering" and ds["n_features"] == 1:
            raise ValueError("Clustering silhouette evidence requires at least 2 feature dimensions")
        job_id = uuid.uuid4().hex
        path = self.upload_dir / f"{job_id}.csv"
        path.write_bytes(payload)
        job = {"job_id": job_id, "filename": Path(filename).name, "task": task, "target": target,
               "status": "ready", "created_at": datetime.now(timezone.utc).isoformat(),
               "progress": {"completed": 0, "total": 0}, "dataset_path": str(path),
                "models": selected, "exclude_columns": excluded or [], "error": None, "results": None,
               "profile": _profile_for(ds), "eligible_models": eligible}
        self.store.save_job(job)
        if auto_start:
            return self.start_job(job_id)
        return self.get_job(job_id)

    def profile(self, job_id: str) -> dict:
        job = self.store.get_job(job_id)
        if job is None:
            raise KeyError(job_id)
        return job["profile"]

    def start_job(self, job_id: str) -> dict:
        with self._lock:
            job = self.store.get_job(job_id)
            if job is None:
                raise KeyError(job_id)
            if job["status"] != "ready":
                raise ValueError("Job already started")
            job["status"] = "queued"
            self.store.save_job(job)
        if self.run_inline:
            self.run_job(job_id)
        else:
            self._executor.submit(self.run_job, job_id)
        return self.get_job(job_id)

    def get_job(self, job_id: str) -> dict:
        job = self.store.get_job(job_id)
        if job is None:
            raise KeyError(job_id)
        return {k: v for k, v in job.items() if k not in {"dataset_path", "results"}}

    def run_job(self, job_id: str) -> None:
        job = self.store.get_job(job_id)
        if job is None or job["status"] != "queued":
            return
        job["status"] = "running"
        self.store.save_job(job)
        try:
            ds = load_csv_dataset(job["dataset_path"], task=job["task"], target=job["target"],
                                  exclude_columns=job["exclude_columns"])
            self.store.upsert_profile({**_profile_for(ds), "fingerprint": ds["fingerprint"]}, ds["fingerprint"])
            specs = (classification_specs() if ds["task"] == "classification" else
                     regression_specs() if ds["task"] == "regression" else
                     {"kmeans": {}, "agglomerative": {}, "dbscan": {}})
            keys = job["models"] or list(specs)
            unknown = set(keys) - set(specs)
            if unknown:
                raise ValueError(f"models not eligible for {ds['task']}: {sorted(unknown)}")
            job["progress"]["total"] = len(keys)
            records = []
            for model_key in keys:
                try:
                    if ds["task"] == "classification":
                        records.append(run_classification(ds, model_key, evaluate_holdout=False))
                    elif ds["task"] == "regression":
                        records.append(run_regression(ds, model_key, evaluate_holdout=False))
                    else:
                        records.append(run_clustering(ds, model_key))
                except Exception as exc:
                    records.append({"experiment_id": f"{ds['key']}__{model_key}__seed42",
                                    "dataset_key": ds["key"], "task": ds["task"],
                                    "model": {"key": model_key, "label": model_key},
                                    "status": "failed", "error": f"{type(exc).__name__}: {exc}"})
                job["progress"]["completed"] += 1
                self.store.save_job(job)
            top3 = add_ranking(records)
            if not any(r["status"] == "ok" for r in records):
                raise RuntimeError("All candidate models failed: " + "; ".join(str(r.get("error")) for r in records))
            # Holdout is a confirmation stage, never a candidate-selection input.
            winner_id = top3[ds["key"]][0]
            winner = next(r for r in records if r["experiment_id"] == winner_id)
            winner_key = winner["model"]["key"]
            if ds["task"] == "classification":
                confirmed = run_classification(ds, winner_key, evaluate_holdout=True)
            elif ds["task"] == "regression":
                confirmed = run_regression(ds, winner_key, evaluate_holdout=True)
            else:
                confirmed = winner
            confirmed["rank"] = 1
            confirmed["tied_with_best"] = winner.get("tied_with_best", False)
            records = [confirmed if r["experiment_id"] == winner_id else r for r in records]
            plots_dir = self.upload_dir / job_id / "plots"
            plots_dir.mkdir(parents=True, exist_ok=True)
            plots = _generate_plots(ds, records, plots_dir)
            report = _render_job_report(ds, records, top3)
            job["results"] = {"dataset": {"key": ds["key"], "fingerprint": ds["fingerprint"],
                                                   "n_samples": ds["n_samples"], "n_features": ds["n_features"]},
                               "records": records, "top3": top3, "plots": plots, "report": report}
            job["status"] = "succeeded"
            self.store.save_records(records)
        except Exception as exc:
            job["status"] = "failed"
            job["error"] = f"{type(exc).__name__}: {exc}"
            job["results"] = {"records": records if "records" in locals() else [],
                               "dataset": {"key": ds["key"], "fingerprint": ds["fingerprint"],
                                           "n_samples": ds["n_samples"], "n_features": ds["n_features"]}
                               if "ds" in locals() else None}
        finally:
            job["finished_at"] = datetime.now(timezone.utc).isoformat()
            self.store.save_job(job)

    def results(self, job_id: str) -> dict:
        job = self.store.get_job(job_id)
        if job is None:
            raise KeyError(job_id)
        if job["status"] != "succeeded":
            raise RuntimeError(job.get("error") or f"job is {job['status']}")
        return job["results"]


def _profile_for(ds: dict) -> dict:
    import numpy as np
    from .profiling import profile_dataset
    x = np.asarray(ds["X"], dtype=float)
    return profile_dataset({"key": ds["key"], "task": ds["task"], "X": x,
                            "feature_names": ds["feature_names"], "y": ds["y"], "y_labels": ds["y_labels"]})


def _generate_plots(ds: dict, records: list[dict], output: Path) -> list[str]:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from sklearn.impute import SimpleImputer
    from sklearn.preprocessing import StandardScaler

    paths: list[str] = []
    X = ds["X"]
    fig, ax = plt.subplots(figsize=(8, 4.5))
    if ds["task"] == "regression":
        ax.hist(ds["y"], bins="auto", color="#347f72", alpha=.85)
        ax.set(title="Target distribution", xlabel=ds.get("target_name") or "target", ylabel="Frequency")
    elif ds["task"] == "classification":
        vals, counts = __import__("numpy").unique(ds["y"], return_counts=True)
        ax.bar([str(v) for v in vals], counts, color="#347f72")
        ax.set(title="Class distribution", xlabel="Class", ylabel="Count")
    else:
        filled = SimpleImputer(strategy="median").fit_transform(X)
        from sklearn.decomposition import PCA
        coords = PCA(n_components=2, random_state=42).fit_transform(StandardScaler().fit_transform(filled))
        ax.scatter(coords[:, 0], coords[:, 1], s=18, alpha=.75, color="#347f72")
        ax.set(title="Dataset projection (PCA; visualization only)", xlabel="PC 1", ylabel="PC 2")
    first = output / "profile.png"
    fig.tight_layout(); fig.savefig(first, dpi=140); plt.close(fig)
    paths.append(str(first))

    okay = [r for r in records if r.get("status") == "ok" and r.get("primary_score") is not None]
    fig, ax = plt.subplots(figsize=(max(8, len(okay) * .65), 4.5))
    names = [r["model"]["label"] for r in okay]
    if ds["task"] == "clustering":
        vals = [r["primary_score"] for r in okay]
    else:
        vals = [(r.get("cv_primary") or {}).get("mean", r["primary_score"]) for r in okay]
    ax.bar(range(len(vals)), vals, color="#347f72")
    ax.set_xticks(range(len(vals)), names, rotation=40, ha="right")
    metric = okay[0]["validation"]["primary_metric"] if okay else "primary metric"
    ax.set(title="Internal silhouette (selection data)" if ds["task"] == "clustering" else "Training CV ranking evidence", ylabel=metric)
    if ds["task"] == "regression":
        ax.invert_yaxis()
    second = output / "benchmark.png"
    fig.tight_layout(); fig.savefig(second, dpi=140); plt.close(fig)
    paths.append(str(second))
    return paths


def _render_job_report(ds: dict, records: list[dict], top3: dict) -> str:
    lines = [f"# Benchmark report — {ds['label']}", "", f"- Task: {ds['task']}",
             f"- Shape: {ds['n_samples']} × {ds['n_features']}",
             f"- Fingerprint: {ds['fingerprint']}", "", "## Results", "",
             "| Rank | Model | CV mean | Holdout primary | Status |", "|---:|---|---:|---:|---|"]
    for record in sorted(records, key=lambda r: r.get("rank") or 999):
        cv = (record.get("cv_primary") or {}).get("mean")
        lines.append(f"| {record.get('rank') or '—'} | {record['model']['label']} | {cv if cv is not None else 'N/A'} | {record.get('primary_score') if record.get('primary_score') is not None else '—'} | {record['status']} |")
    lines.extend(["", "Supervised ranking uses training CV only; holdout metrics are reported separately and not used for selection. Clustering uses silhouette on the submitted dataset. All protocols, scores and failures are produced by the Python engine."])
    return "\n".join(lines)
