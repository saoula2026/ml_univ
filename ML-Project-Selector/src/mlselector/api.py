"""FastAPI boundary for the explicit supervised/unsupervised upload flow.

The mode is always chosen by the user (supervised classification/regression or
unsupervised clustering); the API never infers the mode.  It accepts a bounded
CSV text file, runs the real analysis and returns JSON.  User-uploaded pickles
or other binary formats are rejected and never loaded.  No fallback metrics are
invented: failures return typed 4xx/5xx errors.
"""
from __future__ import annotations

import io
import json
import math
import os
from pathlib import Path

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .meta_model import load_bundle
from .quick_evaluate import analyze_supervised, analyze_unsupervised

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MODEL = ROOT / "models" / "meta_selector_v1.joblib"
MAX_BYTES = 15 * 1024 * 1024
MAX_ROWS = 50000
MAX_COLS = 250
BLOCKED_SUFFIXES = (
    ".pkl", ".pickle", ".joblib", ".npy", ".npz", ".parquet", ".xlsx", ".xls",
    ".feather", ".h5", ".hdf5", ".bin", ".zip", ".gz", ".tar",
)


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
    if len(raw) == 0:
        raise HTTPException(400, "The uploaded file is empty")
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, f"File is larger than {MAX_BYTES // (1024 * 1024)} MB")
    name = (filename or "").lower()
    if name.endswith(BLOCKED_SUFFIXES):
        raise HTTPException(
            400,
            "Unsupported file type: only plain-text CSV is accepted; "
            "pickles and binary/spreadsheet formats are never loaded",
        )
    if b"\x00" in raw[:4096]:
        raise HTTPException(400, "The file appears to be binary; only plain-text CSV is accepted")
    text = None
    for enc in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise HTTPException(400, "Could not decode the file as text CSV")
    # Pick the delimiter from the first non-empty line.
    first = next((ln for ln in text.splitlines() if ln.strip()), "")
    sep = ","
    if first.count(";") > first.count(","):
        sep = ";"
    elif first.count("\t") > first.count(","):
        sep = "\t"
    try:
        df = pd.read_csv(io.StringIO(text), sep=sep, nrows=MAX_ROWS + 1)
    except Exception as exc:
        raise HTTPException(400, f"Could not parse CSV: {type(exc).__name__}: {exc}")
    if len(df) > MAX_ROWS:
        raise HTTPException(413, f"File has more than {MAX_ROWS} rows")
    if df.shape[1] > MAX_COLS:
        raise HTTPException(413, f"File has more than {MAX_COLS} columns")
    df.columns = [str(c).strip() for c in df.columns]
    return df


def _file_info(file: UploadFile, raw: bytes, df: pd.DataFrame) -> dict:
    return {
        "name": file.filename,
        "bytes": len(raw),
        "rows_in_file": int(len(df)),
        "columns_in_file": int(df.shape[1]),
    }


def create_app() -> FastAPI:
    app = FastAPI(title="ML Selector upload API", version="1.1.0")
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
        df = _read_table(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        columns = []
        for c in df.columns:
            s = df[c]
            columns.append({
                "name": str(c),
                "dtype": str(s.dtype),
                "numeric": bool(pd.api.types.is_numeric_dtype(s)),
                "missing": int(s.isna().sum()),
                "unique": int(s.nunique(dropna=True)),
            })
        head = json.loads(df.head(5).to_json(orient="records", date_format="iso"))
        return JSONResponse(_safe({
            "file": {
                "name": file.filename,
                "bytes": len(raw),
                "rows_in_file": int(len(df)),
                "columns_in_file": int(df.shape[1]),
            },
            "columns": columns,
            "head": head,
        }))

    @app.post("/api/analyze/supervised")
    async def analyze_super(
        file: UploadFile = File(...),
        task: str = Form(...),
        target: str = Form(...),
        language: str = Form("en"),
    ):
        raw = await file.read(MAX_BYTES + 1)
        df = _read_table(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        tk = (task or "").strip()
        if tk not in ("classification", "regression"):
            raise HTTPException(400, "task must be classification or regression in supervised mode")
        t = (target or "").strip()
        if not t or t not in df.columns:
            raise HTTPException(400, f"target column '{t}' was not found")
        try:
            result = analyze_supervised(
                df, target=t, task=tk, bundle=_load_model(),
                language="ar" if language == "ar" else "en")
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        except Exception as exc:
            raise HTTPException(500, f"Analysis failed: {type(exc).__name__}: {exc}")
        result["file"] = _file_info(file, raw, df)
        return JSONResponse(_safe(result))

    @app.post("/api/analyze/unsupervised")
    async def analyze_unsupervised_endpoint(
        file: UploadFile = File(...),
        language: str = Form("en"),
    ):
        raw = await file.read(MAX_BYTES + 1)
        df = _read_table(raw, file.filename)
        if df.empty:
            raise HTTPException(400, "The CSV has no data rows")
        try:
            result = analyze_unsupervised(
                df, language="ar" if language == "ar" else "en")
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        except Exception as exc:
            raise HTTPException(500, f"Analysis failed: {type(exc).__name__}: {exc}")
        result["file"] = _file_info(file, raw, df)
        return JSONResponse(_safe(result))

    @app.post("/api/analyze")
    async def analyze(
        file: UploadFile = File(...),
        mode: str = Form(...),
        target: str | None = Form(None),
        task: str | None = Form(None),
        language: str = Form("en"),
    ):
        """Explicit-mode compatibility endpoint; the mode is never inferred."""
        raw = await file.read(MAX_BYTES + 1)
        df = _read_table(raw, file.filename)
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
                result = analyze_supervised(df, target=t, task=tk,
                                            bundle=_load_model(), language=lang)
            else:
                raise HTTPException(
                    400, "mode must be 'supervised' or 'unsupervised' and is chosen by the user")
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(500, f"Analysis failed: {type(exc).__name__}: {exc}")
        result["file"] = _file_info(file, raw, df)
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
