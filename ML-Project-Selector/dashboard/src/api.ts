export type Language = "en" | "ar";
export type Mode = "supervised" | "unsupervised";
export type SupervisedTask = "classification" | "regression";
export type Task = SupervisedTask | "clustering";

export interface ColumnInfo {
  name: string;
  dtype: string;
  numeric: boolean;
  missing: number;
  missing_rate: number;
  unique: number;
  unique_ratio: number;
}

export interface FileInfo {
  name: string | null;
  bytes: number;
  rows_in_file: number;
  columns_in_file: number;
  parse?: ParseInfo;
}

export interface ParseWarning {
  code: string;
  message: string;
}

export interface ParseInfo {
  encoding: string;
  delimiter: string;
  duplicate_headers: number;
  renamed_columns: Array<{ original: string; renamed: string; index: number }>;
  missing_tokens: Record<string, Record<string, number>>;
  mixed_type_columns: Array<{ column: string; numeric_parse_rate: number }>;
  warnings: ParseWarning[];
}

export interface PreviewData {
  total_rows: number;
  total_columns: number;
  shown_columns: string[];
  omitted_columns: string[];
  head: Record<string, unknown>[];
  tail: Record<string, unknown>[];
  omitted_rows: number;
  head_rows: number;
  tail_rows: number;
  truncated_columns: boolean;
  parse: ParseInfo;
}

export interface PreviewResult {
  file: FileInfo;
  columns: ColumnInfo[];
  head: Record<string, unknown>[];
  preview: PreviewData;
}

export interface RecommendationCandidate {
  column: string;
  task: string;
  confidence: number;
  confidence_label: string;
  heuristic_score: number;
  combined_score: number;
  reasons: string[];
  task_probabilities?: Record<string, number>;
}

export interface Recommendation {
  task: Task;
  target: string | null;
  confidence: number;
  confidence_label: string;
  target_confidence: number;
  rule: string;
  reason: string;
  candidates: RecommendationCandidate[];
  characteristics: {
    n_rows: number;
    n_cols: number;
    numeric_columns: number;
    categorical_columns: number;
    missing_rate: number;
    potential_identifiers: Array<Record<string, unknown>>;
  };
  advisory: boolean;
  suggested_target_profile?: Record<string, unknown>;
}

export interface ValidationIssue {
  code: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  target: Record<string, unknown> | null;
  options: {
    discretize?: { available: boolean; default_bins: number; allowed_bins: number[] };
    [key: string]: unknown;
  };
}

export interface MatrixPayload {
  labels: string[];
  values: Array<Array<number | null>>;
}

export interface EdaResult {
  n_rows: number;
  n_cols: number;
  sampled_rows: number;
  target_excluded: string | null;
  columns_used: string[];
  columns_omitted: string[];
  pearson: MatrixPayload | null;
  mutual_information: MatrixPayload | null;
  high_correlation_pairs: Array<{ a: string; b: string; pearson: number }>;
  missing: Array<{ column: string; missing: number; rate: number }>;
  constant_columns: string[];
  duplicate_rows: number;
  duplicate_columns: string[][];
  potential_identifiers: Array<Record<string, unknown>>;
  categorical_columns: Array<{ column: string; n_unique: number; top_values: Array<{ value: string; count: number }> }>;
  numeric_distributions: Array<{
    column: string;
    min: number;
    max: number;
    mean: number;
    median: number;
    std: number;
    bins: Array<{ from: number; to: number; count: number }>;
  }>;
  warnings: ParseWarning[];
  interpretation: Record<string, string>;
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
  params?: Record<string, unknown>;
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

export interface Operation {
  action: string;
  count?: number;
  reason?: string;
  column?: string;
  from?: number;
  to?: number;
  columns?: Array<string | { column: string; reason: string }>;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  std: number;
}

export interface AnalysisResult {
  mode: Mode;
  task: Task;
  target: string | null;
  file?: FileInfo;
  explanation: string;
  explanation_by_language?: Partial<Record<Language, string>>;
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
  validation?: ValidationResult;
  warnings?: ParseWarning[];
  operations?: Operation[];
  selection_rationale?: {
    winner: string;
    winner_label: string;
    primary_metric: string;
    primary_value: number;
    runner_up: string | null;
    runner_up_value: number | null;
    gap: number | null;
    evaluation: string;
    why: string;
    why_by_language?: Partial<Record<Language, string>>;
  };
  feature_importance?: FeatureImportance[];
  cluster_profiles?: Record<string, Record<string, number>>;
  stability?: { metric: string; mean: number; min: number; runs: number };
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

function detailFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (detail) return JSON.stringify(detail);
  }
  return fallback;
}

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      detail = detailFromBody(await res.json(), detail);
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

export function previewFile(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<PreviewResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/api/preview`);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) onProgress(ev.loaded / ev.total);
    };
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body as PreviewResult);
      } else {
        reject(new Error(detailFromBody(body, `${xhr.status} ${xhr.statusText}`)));
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading the file"));
    const fd = new FormData();
    fd.append("file", file, file.name);
    xhr.send(fd);
  });
}

export async function recommendFile(file: File): Promise<Recommendation> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  return readJson<Recommendation>(
    await fetch(`${API_BASE}/api/recommend`, { method: "POST", body: fd }),
  );
}

export async function validateConfig(
  file: File,
  mode: Mode,
  task: SupervisedTask | null,
  target: string | null,
  discretize: boolean,
  nBins: number,
): Promise<ValidationResult> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  fd.append("mode", mode);
  if (task) fd.append("task", task);
  if (target) fd.append("target", target);
  fd.append("discretize", discretize ? "true" : "false");
  fd.append("n_bins", String(nBins));
  return readJson<ValidationResult>(
    await fetch(`${API_BASE}/api/validate`, { method: "POST", body: fd }),
  );
}

export async function computeEda(file: File, target?: string | null): Promise<EdaResult> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  if (target) fd.append("target", target);
  return readJson<EdaResult>(
    await fetch(`${API_BASE}/api/eda`, { method: "POST", body: fd }),
  );
}

export async function analyzeSupervised(
  file: File,
  task: SupervisedTask,
  target: string,
  language: Language,
  discretize = false,
  nBins = 4,
): Promise<AnalysisResult> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  fd.append("task", task);
  fd.append("target", target);
  fd.append("language", language);
  fd.append("discretize", discretize ? "true" : "false");
  fd.append("n_bins", String(nBins));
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
