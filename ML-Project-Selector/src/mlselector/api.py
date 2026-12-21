"""Local HTTP API for profiles, historical experiments, and selector status."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from fastapi import File, Form, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

from .meta_selector import recommend, selector_readiness
from .profiling import profile_dataset
from .store import Store
from .jobs import JobManager
from .data import infer_csv_decisions


class ProfileRequest(BaseModel):
    dataset_key: str = Field(min_length=1, max_length=120)
    task: str
    X: list[list[float]]
    y: list[float | int] | None = None
    feature_names: list[str] | None = None

    @model_validator(mode="after")
    def validate_matrix(self):
        if self.task not in {"classification", "regression", "clustering"}:
            raise ValueError("task must be classification, regression, or clustering")
        if not self.X or len(self.X) > 10000:
            raise ValueError("X must contain 1 to 10000 rows")
        width = len(self.X[0]) if self.X else 0
        if width < 1 or width > 256 or any(len(row) != width for row in self.X):
            raise ValueError("X must be rectangular with 1 to 256 features")
        if self.y is not None and len(self.y) != len(self.X):
            raise ValueError("y length must equal X row count")
        if self.task != "clustering" and self.y is None:
            raise ValueError("y is required for supervised tasks")
        if self.feature_names and len(self.feature_names) != width:
            raise ValueError("feature_names length must equal X feature count")
        return self


class RecommendRequest(BaseModel):
    profile: dict


def create_app(db_path: str | Path | None = None) -> FastAPI:
    path = db_path or os.getenv("MLSELECTOR_DB_PATH", "runtime-data/mlselector.sqlite3")
    store = Store(path)
    store.initialize()
    app = FastAPI(title="ML Project Selector API", version="0.1.0")
    origins = os.getenv("MLSELECTOR_CORS_ORIGINS", "http://127.0.0.1:5175,http://localhost:5175").split(",")
    app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in origins if o.strip()],
                       allow_methods=["GET", "POST"], allow_headers=["*"])
    app.state.store = store
    upload_dir = Path(os.getenv("MLSELECTOR_UPLOAD_DIR", "runtime-data/uploads"))
    manager = JobManager(store, upload_dir,
                         max_upload_bytes=int(os.getenv("MLSELECTOR_MAX_UPLOAD_BYTES", "10000000")))
    app.state.jobs = manager

    @app.get("/api/health")
    def health():
        try:
            store.summary()
            return {"status": "ok", "storage": "ready"}
        except Exception as exc:
            raise HTTPException(503, detail=f"Storage unavailable: {exc}") from exc

    @app.get("/api/summary")
    def summary():
        return store.summary()

    @app.get("/api/datasets")
    def datasets():
        return {"datasets": store.list_profiles()}

    @app.post("/api/datasets/profile")
    def create_profile(request: ProfileRequest):
        X = np.asarray(request.X, dtype=float)
        names = request.feature_names or [f"feature_{i + 1}" for i in range(X.shape[1])]
        ds = {"key": request.dataset_key, "task": request.task, "X": X,
              "feature_names": names, "y": None if request.y is None else np.asarray(request.y),
              "y_labels": None}
        profile = profile_dataset(ds)
        canonical = json.dumps({"task": request.task, "X": request.X, "feature_names": names}, separators=(",", ":"))
        fingerprint = hashlib.sha256(canonical.encode()).hexdigest()[:16]
        profile["fingerprint"] = fingerprint
        store.upsert_profile(profile, fingerprint)
        return {"profile": profile}

    @app.get("/api/experiments")
    def experiments(dataset_key: str | None = None, task: str | None = None):
        return {"records": store.list_experiments(dataset_key, task)}

    @app.post("/api/jobs", status_code=201)
    async def create_job(file: UploadFile = File(...), task: str | None = Form(None),
                         target: str | None = Form(None), models: str | None = Form(None),
                         exclude_columns: str | None = Form(None)):
        try:
            if not (file.filename or "").lower().endswith(".csv"):
                raise HTTPException(415, detail="Upload must be a .csv file")
            model_list = None if not models else [m.strip() for m in models.split(",") if m.strip()]
            excluded = [] if not exclude_columns else [c.strip() for c in exclude_columns.split(",") if c.strip()]
            return manager.create_job(file.file, file.filename or "upload.csv", task=task,
                                      target=target, models=model_list, exclude_columns=excluded, auto_start=False)
        except HTTPException:
            raise
        except ValueError as exc:
            raise HTTPException(422, detail=str(exc)) from exc
        finally:
            await file.close()

    @app.post("/api/inspect-csv")
    async def inspect_csv(file: UploadFile = File(...)):
        try:
            if not (file.filename or "").lower().endswith(".csv"):
                raise HTTPException(415, detail="Upload must be a .csv file")
            return infer_csv_decisions(file.file)
        except HTTPException:
            raise
        except (ValueError, UnicodeDecodeError) as exc:
            raise HTTPException(422, detail=str(exc)) from exc
        finally:
            await file.close()

    @app.get("/api/jobs/{job_id}")
    def get_job(job_id: str):
        try:
            return manager.get_job(job_id)
        except KeyError as exc:
            raise HTTPException(404, detail="Job not found") from exc

    @app.get("/api/jobs/{job_id}/profile")
    def get_job_profile(job_id: str):
        try:
            return {"profile": manager.profile(job_id)}
        except KeyError as exc:
            raise HTTPException(404, detail="Job not found") from exc

    @app.post("/api/jobs/{job_id}/start", status_code=202)
    def start_job(job_id: str):
        try:
            return manager.start_job(job_id)
        except KeyError as exc:
            raise HTTPException(404, detail="Job not found") from exc
        except ValueError as exc:
            raise HTTPException(409, detail=str(exc)) from exc

    @app.get("/api/jobs/{job_id}/models")
    def get_job_models(job_id: str):
        job = store.get_job(job_id)
        if job is None:
            raise HTTPException(404, detail="Job not found")
        return {"eligible_models": job["eligible_models"], "selected_models": job["models"]}

    @app.get("/api/jobs/{job_id}/results")
    def get_job_results(job_id: str):
        try:
            return manager.results(job_id)
        except KeyError as exc:
            raise HTTPException(404, detail="Job not found") from exc
        except RuntimeError as exc:
            raise HTTPException(409, detail=str(exc)) from exc

    @app.get("/api/jobs/{job_id}/plots")
    def get_job_plots(job_id: str):
        try:
            results = manager.results(job_id)
        except KeyError as exc:
            raise HTTPException(404, detail="Job not found") from exc
        except RuntimeError as exc:
            raise HTTPException(409, detail=str(exc)) from exc
        return {"plots": [{"name": Path(p).name, "url": f"/api/jobs/{job_id}/plots/{i}"}
                          for i, p in enumerate(results.get("plots", []))]}

    @app.get("/api/jobs/{job_id}/plots/{index}")
    def get_plot(job_id: str, index: int):
        try:
            paths = manager.results(job_id)["plots"]
            if index < 0 or index >= len(paths):
                raise KeyError(index)
            return FileResponse(paths[index], media_type="image/png")
        except KeyError as exc:
            raise HTTPException(404, detail="Plot not found") from exc
        except RuntimeError as exc:
            raise HTTPException(409, detail=str(exc)) from exc

    @app.get("/api/jobs/{job_id}/report")
    def get_job_report(job_id: str):
        try:
            results = manager.results(job_id)
        except KeyError as exc:
            raise HTTPException(404, detail="Job not found") from exc
        except RuntimeError as exc:
            raise HTTPException(409, detail=str(exc)) from exc
        return PlainTextResponse(results.get("report", "Report unavailable"),
                                 headers={"Content-Disposition": f"attachment; filename={job_id}-report.md"})

    @app.post("/api/selector/train")
    def train_selector():
        result = selector_readiness(store.list_experiments())
        if result["status"] == "insufficient_evidence":
            return result
        result["status"] = "evaluation_required"
        result["reason"] = "No selector is trained: implement grouped evaluation before fitting or persisting a model."
        return result

    @app.post("/api/selector/recommend")
    def selector_recommend(request: RecommendRequest):
        return recommend(request.profile, store.list_experiments())

    return app


app = create_app()
