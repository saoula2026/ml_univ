"""FastAPI boundary for the explicit supervised/unsupervised upload flow.

The mode is always chosen by the user (supervised classification/regression or
unsupervised clustering); the API never infers the mode.  It accepts a bounded
CSV text file, runs the real analysis and returns JSON.  User-uploaded pickles
or other binary formats are rejected and never loaded.  No fallback metrics are
invented: failures return typed 4xx/5xx errors.
"""
from __future__ import annotations

import math
import os
from pathlib import Path

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .eda import compute_eda
from .ingestion import (
    BLOCKED_SUFFIXES, MAX_BYTES, MAX_COLS, MAX_ROWS, IngestionError,
    column_profiles, preview_payload, read_table,
)
from .meta_model import load_bundle
from .quick_evaluate import analyze_supervised, analyze_unsupervised
from .target_inference import recommend_task_and_target
from .validation import validate_configuration

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MODEL = ROOT / "models" / "meta_selector_v1.joblib"


def _safe(v):
    if isinstance(v, dict):
        return {str(k): _safe(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_safe(x) for x in v]
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        f = float(v)
        return f if math.isfinite(f) else None
    if isinstance(v, (np.bool_,)):
        return bool(v)
    if isinstance(v, (pd.Timestamp, np.datetime64)):
        return str(v)
    if v is pd.NA or v is pd.NaT:
        return None
    return v


def _load_model() -> dict | None:
    """Load the server's own trusted model bundle (never an uploaded file)."""
    path = Path(os.environ.get("MLSELECTOR_META_MODEL", str(DEFAULT_MODEL)))
    if not path.exists():
        return None
    try:
        return load_bundle(path)
    except Exception:
        return None


def _read_table(raw: bytes, filename: str | None) -> pd.DataFrame:
    try:
        df, _ = read_table(raw, filename)
        return df
    except IngestionError as exc:
        raise HTTPException(exc.status, str(exc))


def _read_with_meta(raw: bytes, filename: str | None) -> tuple[pd.DataFrame, dict]:
    try:
        return read_table(raw, filename)
    except IngestionError as exc:
        raise HTTPException(exc.status, str(exc))


def _as_bool(value: str | bool | None) -> bool:
    if isinstance(value, bool):
        return value
    return str(value or "").strip().lower() in ("1", "true", "yes", "on")


def _file_info(file: UploadFile, raw: bytes, df: pd.DataFrame, meta: dict | None = None) -> dict:
    info = {
        "name": file.filename,
        "bytes": len(raw),
        "rows_in_file": int(len(df)),
        "columns_in_file": int(df.shape[1]),
    }
    if meta is not None:
        info["parse"] = meta
    return info


def create_app() -> FastAPI:
    app = FastAPI(title="ML Selector upload API", version="1.2.0")
    origins = os.environ.get(
        "MLSELECTOR_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5174,http://127.0.0.1:5174",
    ).split(",")
    app.add_middleware(
        CORSMiddleware, allow_origins=[o.strip() for o in origins if o.strip()],
        allow_credentials=False, allow_methods=["*"], allow_headers=["*"],
    )

    @app.get("/api/health")
    def health():
        bundle = _load_model()
        return {
            "status": "ok",
            "meta_model_loaded": bundle is not None,
            "model_version": (bundle or {}).get("model_version"),
            "n_training_datasets": (bundle or {}).get("metadata", {}).get("n_datasets"),
        }

    @app.get("/api/meta-model")
    def meta_model():
        bundle = _load_model()
        if bundle is None:
            return {"loaded": False, "model_version": None}
        return {
            "loaded": True,
            "model_version": bundle.get("model_version"),
            "metadata": bundle.get("metadata"),
            "evaluation": bundle.get("evaluation"),
            "feature_importances": bundle.get("feature_importances"),
            "baselines": bundle.get("baselines"),
        }

    @app.post("/api/preview")
    async def preview(file: UploadFile = File(...)):
        raw = await file.read(MAX_BYTES + 1)
        df, meta = _read_with_meta(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        pv = preview_payload(df, meta)
        return JSONResponse(_safe({
            "file": _file_info(file, raw, df, meta),
            "columns": column_profiles(df),
            "head": pv["head"],
            "preview": pv,
        }))

    @app.post("/api/recommend")
    async def recommend(file: UploadFile = File(...)):
        raw = await file.read(MAX_BYTES + 1)
        df, _meta = _read_with_meta(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        try:
            rec = recommend_task_and_target(df, bundle=_load_model())
        except Exception as exc:
            raise HTTPException(500, f"Recommendation failed: {type(exc).__name__}: {exc}")
        return JSONResponse(_safe(rec))

    @app.post("/api/validate")
    async def validate(
        file: UploadFile = File(...),
        mode: str = Form(...),
        task: str | None = Form(None),
        target: str | None = Form(None),
        discretize: str = Form("false"),
        n_bins: int = Form(4),
    ):
        raw = await file.read(MAX_BYTES + 1)
        df, _meta = _read_with_meta(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        result = validate_configuration(
            df, (mode or "").strip(), (task or "").strip() or None,
            (target or "").strip() or None,
            discretize=_as_bool(discretize), n_bins=int(n_bins),
        )
        return JSONResponse(_safe(result))

    @app.post("/api/eda")
    async def eda(
        file: UploadFile = File(...),
        target: str | None = Form(None),
    ):
        raw = await file.read(MAX_BYTES + 1)
        df, _meta = _read_with_meta(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        t = (target or "").strip() or None
        if t is not None and t not in df.columns:
            raise HTTPException(400, f"target column '{t}' was not found")
        try:
            result = compute_eda(df, target=t)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        return JSONResponse(_safe(result))

    @app.post("/api/analyze/supervised")
    async def analyze_super(
        file: UploadFile = File(...),
        task: str = Form(...),
        target: str = Form(...),
        language: str = Form("en"),
        discretize: str = Form("false"),
        n_bins: int = Form(4),
    ):
        raw = await file.read(MAX_BYTES + 1)
        df, meta = _read_with_meta(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        tk = (task or "").strip()
        if tk not in ("classification", "regression"):
            raise HTTPException(400, "task must be classification or regression in supervised mode")
        t = (target or "").strip()
        if not t or t not in df.columns:
            raise HTTPException(400, f"target column '{t}' was not found")
        check = validate_configuration(
            df, "supervised", tk, t,
            discretize=_as_bool(discretize), n_bins=int(n_bins))
        if not check["ok"]:
            raise HTTPException(400, check["errors"][0]["message"])
        try:
            result = analyze_supervised(
                df, target=t, task=tk, bundle=_load_model(),
                language="ar" if language == "ar" else "en",
                discretize=_as_bool(discretize), n_bins=int(n_bins))
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        except Exception as exc:
            raise HTTPException(500, f"Analysis failed: {type(exc).__name__}: {exc}")
        result["file"] = _file_info(file, raw, df, meta)
        return JSONResponse(_safe(result))

    @app.post("/api/analyze/unsupervised")
    async def analyze_unsupervised_endpoint(
        file: UploadFile = File(...),
        language: str = Form("en"),
    ):
        raw = await file.read(MAX_BYTES + 1)
        df, meta = _read_with_meta(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        try:
            result = analyze_unsupervised(
                df, language="ar" if language == "ar" else "en")
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        except Exception as exc:
            raise HTTPException(500, f"Analysis failed: {type(exc).__name__}: {exc}")
        result["file"] = _file_info(file, raw, df, meta)
        return JSONResponse(_safe(result))

    @app.post("/api/analyze")
    async def analyze(
        file: UploadFile = File(...),
        mode: str = Form(...),
        target: str | None = Form(None),
        task: str | None = Form(None),
        language: str = Form("en"),
        discretize: str = Form("false"),
        n_bins: int = Form(4),
    ):
        """Explicit-mode compatibility endpoint; the mode is never inferred."""
        raw = await file.read(MAX_BYTES + 1)
        df, meta = _read_with_meta(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        m = (mode or "").strip()
        lang = "ar" if language == "ar" else "en"
        try:
            if m == "unsupervised":
                result = analyze_unsupervised(df, language=lang)
            elif m == "supervised":
                tk = (task or "").strip()
                if tk not in ("classification", "regression"):
                    raise HTTPException(
                        400, "task must be classification or regression for supervised mode")
                t = (target or "").strip()
                if not t or t not in df.columns:
                    raise HTTPException(400, f"target column '{t}' was not found")
                check = validate_configuration(
                    df, "supervised", tk, t,
                    discretize=_as_bool(discretize), n_bins=int(n_bins))
                if not check["ok"]:
                    raise HTTPException(400, check["errors"][0]["message"])
                result = analyze_supervised(
                    df, target=t, task=tk, bundle=_load_model(), language=lang,
                    discretize=_as_bool(discretize), n_bins=int(n_bins))
            else:
                raise HTTPException(
                    400, "mode must be 'supervised' or 'unsupervised' and is chosen by the user")
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(500, f"Analysis failed: {type(exc).__name__}: {exc}")
        result["file"] = _file_info(file, raw, df, meta)
        return JSONResponse(_safe(result))

    # Serve the built dashboard when present (handy for a single-process demo).
    dist = Path(os.environ.get(
        "MLSELECTOR_DASHBOARD_DIST", str(ROOT / "dashboard" / "dist")))
    if (dist / "index.html").exists():
        from fastapi.staticfiles import StaticFiles
        app.mount("/", StaticFiles(directory=str(dist), html=True), name="dashboard")
    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("mlselector.api:app", host="127.0.0.1", port=8000, reload=False)
