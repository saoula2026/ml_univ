export interface CvStat {
  mean: number;
  std: number;
  per_fold?: number[] | null;
}

export interface ExperimentRecord {
  schema_version: string;
  experiment_id: string;
  dataset_key: string;
  dataset_label: string;
  task: "classification" | "regression" | "clustering";
  status: "ok" | "failed";
  error: string | null;
  random_seed: number;
  timestamp_utc: string;
  dataset: {
    fingerprint_sha256_16: string;
    n_samples: number;
    n_features: number;
    feature_names: string[];
  };
  model: {
    key: string;
    label: string;
    hyperparameters: Record<string, unknown>;
  };
  preprocessing?: { scale: boolean; steps: string[] };
  validation: { strategy: string; folds?: number; primary_metric: string };
  cv?: Record<string, CvStat>;
  metrics_holdout?: Record<string, unknown> & {
    confusion_matrix?: number[][];
    classes?: number[];
    cluster_sizes?: Record<string, number>;
  };
  parameter_sweep?: Array<Record<string, unknown>>;
  primary_score?: number | null;
  // Backend-computed ranking (brief §10) — frontend only displays these.
  rank?: number | null;
  tied_with_best?: boolean;
  dataset_meta?: Record<string, unknown>;
  model_meta?: { probabilities?: boolean; diagnostics?: string; limitations?: string };
  search_space?: Record<string, unknown[]>;
  scoring?: Record<string, unknown> | null;
  cv_primary?: { metric: string; mean: number; std: number } | null;
  execution?: Record<string, number>;
  environment?: Record<string, string>;
  git?: { commit: string | null; branch: string | null };
}

export interface DatasetProfile {
  dataset_key: string;
  task: string;
  n_samples: number;
  n_features: number;
  missing_total: number;
  missing_rate: number;
  duplicate_rows: number;
  constant_features: string[];
  scale_disparity_std_ratio: number | null;
  warnings: string[];
  feature_stats: Array<{ name: string; mean: number; std: number; min: number; max: number; skew: number }>;
  top_feature_correlations: Array<{ a: string; b: string; r: number }>;
  classification?: {
    n_classes: number;
    class_counts: Record<string, number>;
    imbalance_ratio_max_min: number;
    stratification_feasible_5fold: boolean;
  };
  regression?: {
    target: { min: number; max: number; mean: number; std: number; skew: number; n_extreme_abs_z_gt_3: number };
    top_feature_target_correlations: Array<{ feature: string; r: number }>;
  };
  clustering?: { known_ground_truth_classes_not_used_for_selection: number; note: string };
}

export interface ExperimentExport {
  schema_version: string;
  generated_at: string;
  note: string;
  environment: Record<string, string>;
  git: { commit: string | null; branch: string | null };
  n_records: number;
  n_ok: number;
  profiles?: Record<string, DatasetProfile>;
  top3?: Record<string, string[]>;
  records: ExperimentRecord[];
}
