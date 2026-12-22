export type Language = "en" | "ar";
export type Mode = "supervised" | "unsupervised";
export type SupervisedTask = "classification" | "regression";
export type Task = SupervisedTask | "clustering";

export interface ColumnInfo {
  name: string;
  dtype: string;
  numeric: boolean;
  missing: number;
  unique: number;
}

export interface FileInfo {
  name: string | null;
  bytes: number;
  rows_in_file: number;
  columns_in_file: number;
}

export interface PreviewResult {
  file: FileInfo;
  columns: ColumnInfo[];
  head: Record<string, unknown>[];
}

export interface MetricStat {
  mean: number;
  std: number;
  per_fold: number[];
}

export interface Candidate {
  model: string;
  label?: string;
  status?: string;
  primary?: number;
  primary_metric?: string;
  error?: string;
  [key: string]: unknown;
}

export interface Interval {
  low: number;
  high: number;
  n: number;
}

export interface ConfidenceIntervals {
  n_resamples: number;
  confidence: number;
  seed: number;
  method: string;
  metrics: Record<string, Interval>;
}

export interface AnalysisResult {
  mode: Mode;
  task: Task;
  target: string | null;
  file?: FileInfo;
  explanation: string;
  profile: {
    n_rows: number;
    n_cols: number;
    columns: string[];
    missing_rate: number;
    numeric_columns: number;
    categorical_columns: number;
  };
  winner: Candidate;
  ranking: Candidate[];
  metrics: Record<string, unknown>;
  plots: Record<string, unknown>;
  protocol: Record<string, unknown>;
  confidence_intervals?: ConfidenceIntervals;
  recommendation: Record<string, unknown>;
  model: {
    version?: string | null;
    source?: string | null;
    evidence?: Record<string, unknown> | null;
    global_best?: string | null;
    simple_rule?: string | null;
  };
}

export interface HealthResult {
  status: string;
  meta_model_loaded: boolean;
  model_version: string | null;
  n_training_datasets: number | null;
}

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "").replace(/\/$/, "");

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
      else if (body?.detail) detail = JSON.stringify(body.detail);
    } catch {
      // keep the status text
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function getHealth(): Promise<HealthResult> {
  return readJson<HealthResult>(await fetch(`${API_BASE}/api/health`));
}

export async function previewFile(file: File): Promise<PreviewResult> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  return readJson<PreviewResult>(
    await fetch(`${API_BASE}/api/preview`, { method: "POST", body: fd }),
  );
}

export async function analyzeSupervised(
  file: File,
  task: SupervisedTask,
  target: string,
  language: Language,
): Promise<AnalysisResult> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  fd.append("task", task);
  fd.append("target", target);
  fd.append("language", language);
  return readJson<AnalysisResult>(
    await fetch(`${API_BASE}/api/analyze/supervised`, { method: "POST", body: fd }),
  );
}

export async function analyzeUnsupervised(
  file: File,
  language: Language,
): Promise<AnalysisResult> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  fd.append("language", language);
  return readJson<AnalysisResult>(
    await fetch(`${API_BASE}/api/analyze/unsupervised`, { method: "POST", body: fd }),
  );
}
