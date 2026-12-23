"""CSV ingestion with explicit, reportable parsing decisions.

The upload boundary deliberately accepts only plain-text delimited files.
Parsing records the chosen encoding, delimiter, duplicate-header repairs,
missing-value sentinels and mixed-type columns so the dashboard can explain
what happened instead of silently changing the data.
"""
from __future__ import annotations

import csv
import io

import numpy as np
import pandas as pd

MAX_BYTES = 15 * 1024 * 1024
MAX_ROWS = 50000
MAX_COLS = 250
BLOCKED_SUFFIXES = (
    ".pkl", ".pickle", ".joblib", ".npy", ".npz", ".parquet", ".xlsx", ".xls",
    ".feather", ".h5", ".hdf5", ".bin", ".zip", ".gz", ".tar",
)
MISSING_TOKENS = {"?", "NA", "N/A", "n/a", "null", "NULL", "None", "none", "-", "—", ""}


class IngestionError(ValueError):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def _decode(raw: bytes) -> tuple[str, str]:
    for enc in ("utf-8-sig", "utf-8"):
        try:
            return raw.decode(enc), enc
        except UnicodeDecodeError:
            continue
    try:
        candidate = raw.decode("cp1256")
        # Prefer cp1256 only when it actually reveals Arabic characters.
        if any("\u0600" <= ch <= "\u06ff" for ch in candidate):
            return candidate, "cp1256"
    except UnicodeDecodeError:
        pass
    try:
        return raw.decode("latin-1"), "latin-1"
    except UnicodeDecodeError as exc:
        raise IngestionError(f"Could not decode the file as text CSV: {exc}")


def _sniff_delimiter(text: str) -> str:
    sample = "\n".join(text.splitlines()[:20])
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
        return dialect.delimiter
    except Exception:
        pass
    first = next((ln for ln in text.splitlines() if ln.strip()), "")
    # Count outside quotes as a simple fallback.
    counts = {",": 0, ";": 0, "\t": 0, "|": 0}
    in_quotes = False
    for ch in first:
        if ch == '"':
            in_quotes = not in_quotes
        elif not in_quotes and ch in counts:
            counts[ch] += 1
    best = max(counts, key=counts.get)
    return best if counts[best] else ","


def _raw_header(text: str, sep: str) -> list[str]:
    first = next((ln for ln in text.splitlines() if ln.strip()), "")
    try:
        return [h.strip() for h in next(csv.reader([first], delimiter=sep))]
    except Exception:
        return [h.strip() for h in first.split(sep)]


def _dedupe_columns(cols: list[str]) -> tuple[list[str], list[dict]]:
    seen: dict[str, int] = {}
    out: list[str] = []
    repairs: list[dict] = []
    for i, raw in enumerate(cols):
        name = str(raw).strip() or f"column_{i + 1}"
        base = name
        if name in seen:
            seen[name] += 1
            name = f"{base}__{seen[name]}"
            repairs.append({"original": base, "renamed": name, "index": i})
        else:
            seen[name] = 1
        out.append(name)
    return out, repairs


def read_table(raw: bytes, filename: str | None = None) -> tuple[pd.DataFrame, dict]:
    if len(raw) == 0:
        raise IngestionError("The uploaded file is empty")
    if len(raw) > MAX_BYTES:
        raise IngestionError(f"File is larger than {MAX_BYTES // (1024 * 1024)} MB", status=413)
    name = (filename or "").lower()
    if name.endswith(BLOCKED_SUFFIXES):
        raise IngestionError(
            "Unsupported file type: only plain-text CSV is accepted; "
            "pickles and binary/spreadsheet formats are never loaded",
        )
    if b"\x00" in raw[:4096]:
        raise IngestionError("The file appears to be binary; only plain-text CSV is accepted")

    text, encoding = _decode(raw)
    sep = _sniff_delimiter(text)
    header = _raw_header(text, sep)
    warnings: list[dict] = []
    duplicate_header_count = len(header) - len(set(h.strip() for h in header))
    if duplicate_header_count:
        warnings.append({
            "code": "duplicate_headers",
            "message": f"{duplicate_header_count} duplicate header name(s) were renamed with a numeric suffix.",
        })

    try:
        df = pd.read_csv(io.StringIO(text), sep=sep, nrows=MAX_ROWS + 1)
    except Exception as exc:
        raise IngestionError(f"Could not parse CSV: {type(exc).__name__}: {exc}")
    if len(df) > MAX_ROWS:
        raise IngestionError(f"File has more than {MAX_ROWS} rows", status=413)
    if df.shape[1] > MAX_COLS:
        raise IngestionError(f"File has more than {MAX_COLS} columns", status=413)
    if df.shape[1] == 0:
        raise IngestionError("The CSV has no columns")

    deduped, repairs = _dedupe_columns([str(c) for c in df.columns])
    df.columns = deduped
    if repairs:
        warnings.append({
            "code": "renamed_columns",
            "message": "Blank or duplicate headers were repaired; see renamed_columns.",
        })

    # Explicit missing-value sentinels.  Counts are reported per column.
    missing_tokens: dict[str, dict[str, int]] = {}
    for c in df.columns:
        if pd.api.types.is_numeric_dtype(df[c]) or pd.api.types.is_bool_dtype(df[c]):
            continue
        s = df[c].astype("object")
        mask = s.map(lambda v: isinstance(v, str) and v.strip() in MISSING_TOKENS)
        if mask.any():
            counts = s[mask].astype(str).str.strip().value_counts().to_dict()
            missing_tokens[str(c)] = {str(k): int(v) for k, v in counts.items()}
            df.loc[mask, c] = np.nan
    if missing_tokens:
        warnings.append({
            "code": "missing_tokens_converted",
            "message": "Recognized missing-value tokens such as '?' or 'NA' were converted to missing values.",
        })

    # Mixed numeric/text columns are kept as text but reported.
    mixed = []
    for c in df.columns:
        s = df[c]
        if pd.api.types.is_numeric_dtype(s) or pd.api.types.is_bool_dtype(s):
            continue
        observed = s.dropna()
        if len(observed) == 0:
            continue
        parsed = pd.to_numeric(observed, errors="coerce")
        rate = float(parsed.notna().mean())
        if 0.05 < rate < 0.95:
            mixed.append({"column": str(c), "numeric_parse_rate": round(rate, 3)})
    if mixed:
        warnings.append({
            "code": "mixed_type_columns",
            "message": "Some columns contain both numeric and text values; they will be treated as categorical.",
        })

    meta = {
        "encoding": encoding,
        "delimiter": {"\t": "tab", ",": "comma", ";": "semicolon", "|": "pipe"}.get(sep, sep),
        "duplicate_headers": int(duplicate_header_count),
        "renamed_columns": repairs,
        "missing_tokens": missing_tokens,
        "mixed_type_columns": mixed,
        "warnings": warnings,
    }
    return df, meta


def column_profiles(df: pd.DataFrame) -> list[dict]:
    out = []
    for c in df.columns:
        s = df[c]
        numeric = bool(pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s))
        out.append({
            "name": str(c),
            "dtype": str(s.dtype),
            "numeric": numeric,
            "missing": int(s.isna().sum()),
            "missing_rate": round(float(s.isna().mean()), 4),
            "unique": int(s.nunique(dropna=True)),
            "unique_ratio": round(float(s.nunique(dropna=True) / max(len(s), 1)), 4),
        })
    return out


def preview_payload(df: pd.DataFrame, meta: dict, *,
                    max_columns: int = 10, head_rows: int = 10,
                    tail_rows: int = 10) -> dict:
    shown = [str(c) for c in df.columns[:max_columns]]
    omitted_cols = [str(c) for c in df.columns[max_columns:]]
    head = df.head(head_rows)[shown]
    tail = df.tail(tail_rows)[shown]
    omitted_rows = max(0, len(df) - len(head) - len(tail))
    return {
        "total_rows": int(len(df)),
        "total_columns": int(df.shape[1]),
        "shown_columns": shown,
        "omitted_columns": omitted_cols,
        "head": head.to_dict(orient="records"),
        "tail": tail.to_dict(orient="records"),
        "omitted_rows": int(omitted_rows),
        "head_rows": int(len(head)),
        "tail_rows": int(len(tail)),
        "truncated_columns": bool(omitted_cols),
        "parse": meta,
    }
