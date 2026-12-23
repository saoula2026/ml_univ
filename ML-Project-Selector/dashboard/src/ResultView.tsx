import type {
  AnalysisResult, Candidate, Language, MetricStat, Operation, Task,
} from "./api";
import {
  ClusterSweepChart, ConfusionMatrixChart, FeatureImportanceChart,
  ResidualChart, RocChart, ScatterChart,
} from "./Charts";
import { localizeCiMethod, localizeIssue, localizeOperationReason, localizeProtocolNote, localizeProtocolValue, localizeStatus, t, type MessageKey } from "./i18n";

const METRIC_LABELS: Record<string, MessageKey> = {
  f1_macro: "metricF1",
  accuracy: "metricAccuracy",
  balanced_accuracy: "metricBalanced",
  rmse: "metricRmse",
  mae: "metricMae",
  r2: "metricR2",
  silhouette: "metricSilhouette",
  davies_bouldin: "metricDB",
  calinski_harabasz: "metricCH",
  n_clusters: "metricNClusters",
  noise_ratio: "metricNoise",
  roc_auc: "metricRocAuc",
};

const PROTOCOL_LABELS: Record<string, MessageKey> = {
  strategy: "strategy",
  folds: "folds",
  rows_used: "rowsUsed",
  features_used: "featuresUsed",
  row_cap: "rowCap",
  feature_cap: "featureCap",
  note: "protocolNote",
  evaluation: "strategy",
  train_rows: "trainRows",
  holdout_rows: "rowsUsed",
  feature_selection_scope: "selectionScope",
  shortlist_scope: "selectionScope",
  discretization_truth: "truthBinning",
  selection_bias: "status",
  discretized: "taskLabel",
};

const TASK_LABELS: Record<Task, MessageKey> = {
  classification: "classification",
  regression: "regression",
  clustering: "unsupervised",
};

const RATE_METRICS = new Set([
  "f1_macro", "accuracy", "balanced_accuracy", "noise_ratio",
  "roc_auc", "precision", "recall",
]);

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function fmt(v: unknown, digits = 4): string {
  const n = num(v);
  if (n === null) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

function fmtMetric(key: string, v: unknown): string {
  const n = num(v);
  if (n === null) return "—";
  if (RATE_METRICS.has(key)) return `${(n * 100).toFixed(2)}%`;
  if (key === "n_clusters" || key === "support") return String(Math.round(n));
  if (key === "n_evaluated") return String(Math.round(n));
  return fmt(n, 4);
}

function statOf(cand: Candidate, key: string): MetricStat | null {
  const raw = cand[key];
  if (raw && typeof raw === "object" && typeof (raw as MetricStat).mean === "number") {
    return raw as MetricStat;
  }
  return null;
}

function rankingCell(cand: Candidate, key: string, task: Task): string {
  if (task === "clustering") return fmtMetric(key, cand[key]);
  const s = statOf(cand, key);
  if (!s) return "—";
  return `${fmtMetric(key, s.mean)} ± ${fmtMetric(key, s.std)}`;
}

function primaryCell(cand: Candidate, task: Task): string {
  if (task === "clustering") return fmtMetric("silhouette", cand.primary);
  const key = task === "classification" ? "f1_macro" : "rmse";
  return fmtMetric(key, cand.primary ?? statOf(cand, key)?.mean);
}

function labelFor(key: string, lang: Language): string {
  const k = METRIC_LABELS[key];
  return k ? t(lang, k) : key;
}

function metricsFor(task: Task, metrics: Record<string, unknown>): string[] {
  if (task === "classification") {
    const keys = ["f1_macro", "accuracy", "balanced_accuracy"];
    if (metrics.roc_auc !== undefined && metrics.roc_auc !== null) keys.push("roc_auc");
    return keys;
  }
  if (task === "regression") return ["rmse", "mae", "r2"];
  return ["silhouette", "davies_bouldin", "calinski_harabasz", "n_clusters", "noise_ratio"];
}

function rankingMetricsFor(task: Task): string[] {
  if (task === "classification") return ["f1_macro", "accuracy", "balanced_accuracy"];
  if (task === "regression") return ["rmse", "mae", "r2"];
  return ["silhouette", "davies_bouldin", "calinski_harabasz", "n_clusters", "noise_ratio"];
}

function sourceLabel(source: string | null | undefined, lang: Language): string {
  if (source === "learned") return t(lang, "sourceLearned");
  if (source === "baseline") return t(lang, "sourceBaseline");
  if (source === "rule") return t(lang, "sourceRule");
  return t(lang, "sourceUnknown");
}

function operationLabel(op: Operation, lang: Language): string {
  if (op.action === "drop_rows") return t(lang, "opDropRows");
  if (op.action === "drop_columns") return t(lang, "opDropColumns");
  if (op.action === "cap_rows") return t(lang, "opCapRows");
  if (op.action === "cap_features") return t(lang, "opCapFeatures");
  if (op.action === "flag_duplicates") return t(lang, "opFlagDuplicates");
  return t(lang, "opDefault");
}

function describeColumns(op: Operation, lang: Language): string {
  if (!op.columns || op.columns.length === 0) return "";
  return op.columns
    .map((c) => (typeof c === "string" ? c : `${c.column} (${localizeOperationReason(lang, c.reason)})`))
    .join(", ");
}

export function ResultView({ result, lang }: { result: AnalysisResult; lang: Language }) {
  const task = result.task;
  const metrics = result.metrics ?? {};
  const plots = result.plots ?? {};
  const ci = result.confidence_intervals?.metrics ?? {};
  const evidence = result.model?.evidence ?? null;
  const winner = result.winner ?? { model: "—" };
  const params = winner.params as Record<string, unknown> | undefined;
  const metricKeys = metricsFor(task, metrics);
  const rankKeys = rankingMetricsFor(task);
  const perClass = metrics.per_class as Record<string, Record<string, number>> | undefined;
  const cmContainer = plots.confusion_matrix as Record<string, unknown> | undefined;
  const cmClasses = (plots.classes as string[] | undefined)
    ?? (cmContainer?.classes as string[] | undefined) ?? [];
  const cmMatrix = (plots.matrix as number[][] | undefined)
    ?? (cmContainer?.matrix as number[][] | undefined) ?? [];
  const roc = plots.roc as
    { auc: number; fpr: number[]; tpr: number[]; classes?: string[] } | undefined;
  const regressionPlot = plots.predicted_vs_actual as { points?: Array<Record<string, number>> } | undefined;
  const regressionPoints = regressionPlot?.points
    ?? (task === "regression" ? (plots.points as Array<Record<string, number>> | undefined) : undefined)
    ?? [];
  const residuals = plots.residuals as
    | { points: Array<{ predicted: number; residual: number }>; summary?: Record<string, number> }
    | undefined;
  const pcaPlot = plots.pca_clusters as
    | { points?: Array<Record<string, number>>; explained_variance?: number[]; n_components?: number }
    | undefined;
  const pcaPoints = pcaPlot?.points
    ?? (task === "clustering" ? (plots.points as Array<Record<string, number>> | undefined) : undefined)
    ?? [];
  const sweep = (plots.sweep as { kmeans?: Array<{ k: number; inertia: number; silhouette: number }> } | undefined)?.kmeans ?? [];
  const importance = result.feature_importance ?? [];
  const rationale = result.selection_rationale;
  const operations = result.operations ?? [];
  const warnings = [...(result.warnings ?? []), ...((result.validation?.warnings) ?? [])]
    .filter((w, i, arr) => arr.findIndex((x) => x.code === w.code) === i);

  return (
    <div className="results-stack">
      <nav className="result-nav" aria-label={t(lang, "resultSections")}>
        <a href="#result-overview">{t(lang, "resultOverview")}</a>
        <a href="#result-winner">{t(lang, "resultComparison")}</a>
        <a href="#result-ranking">{t(lang, "rankingTitle")}</a>
        <a href="#result-diagnostics">{t(lang, "resultDiagnostics")}</a>
        <a href="#result-protocol">{t(lang, "protocolTitle")}</a>
      </nav>
      <section className="card result-head" id="result-overview">
        <div className="badges">
          <span className="badge strong">
            {result.mode === "supervised" ? t(lang, "modeSupervisedBadge") : t(lang, "modeUnsupervisedBadge")}
          </span>
          <span className="badge">{t(lang, TASK_LABELS[task])}</span>
          <span className="badge">
            {t(lang, "targetLabel")}: {result.target ?? t(lang, "noTarget")}
          </span>
          {result.file && (
            <span className="badge">
              {result.file.name} · {result.file.rows_in_file} × {result.file.columns_in_file}
            </span>
          )}
        </div>
        <h2>{t(lang, "results")}</h2>
        <p className="explanation">{result.explanation_by_language?.[lang] ?? result.explanation}</p>
      </section>

      {warnings.length > 0 && (
        <section className="card warnings-card">
          <h2>{t(lang, "warningsTitle")}</h2>
          <ul className="warning-list">
            {warnings.map((w) => (
              <li key={w.code}>{localizeIssue(lang, w.code, w.message)}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="card" id="result-winner">
        <div className="winner-grid">
          <div>
            <h3>{t(lang, "winner")}</h3>
            <div className="winner-name">{winner.label ?? winner.model}</div>
            {params && Object.keys(params).length > 0 && (
              <p className="muted small">
                {t(lang, "winnerParams")}:{" "}
                {Object.entries(params).map(([k, v]) => `${k}=${String(v)}`).join(", ")}
              </p>
            )}
          </div>
          <dl className="kv">
            <dt>{t(lang, "source")}</dt>
            <dd>{sourceLabel(result.model?.source, lang)}</dd>
            <dt>{t(lang, "version")}</dt>
            <dd>{result.model?.version ?? "—"}</dd>
          </dl>
        </div>
        <div className="evidence-box">
          <h4>{t(lang, "evidence")}</h4>
          {evidence && Object.keys(evidence).length > 0 ? (
            <div className="evidence-grid">
              {evidence.n_datasets !== undefined && (
                <div><span>{t(lang, "evidenceDatasets")}</span><b>{fmt(evidence.n_datasets)}</b></div>
              )}
              {evidence.top1_accuracy !== undefined && (
                <div><span>{t(lang, "evidenceTop1")}</span><b>{fmtMetric("accuracy", evidence.top1_accuracy)}</b></div>
              )}
              {evidence.top3_accuracy !== undefined && (
                <div><span>{t(lang, "evidenceTop3")}</span><b>{fmtMetric("accuracy", evidence.top3_accuracy)}</b></div>
              )}
              {evidence.mean_normalized_regret !== undefined && (
                <div><span>{t(lang, "evidenceRegret")}</span><b>{fmt(evidence.mean_normalized_regret)}</b></div>
              )}
            </div>
          ) : (
            <p className="muted small">{t(lang, "noEvidence")}</p>
          )}
        </div>
      </section>

      {rationale && (
        <section className="card">
          <h2>{t(lang, "selectionRationale")}</h2>
           <p>{rationale.why_by_language?.[lang] ?? rationale.why}</p>
          <div className="metric-cards small-cards">
            <div className="metric-card">
              <span>{t(lang, "rationaleRunnerUp")}</span>
              <b>{rationale.runner_up ?? "—"}</b>
            </div>
            <div className="metric-card">
              <span>{t(lang, "rationaleGap")}</span>
              <b>{rationale.gap === null ? "—" : fmt(rationale.gap)}</b>
            </div>
            <div className="metric-card">
              <span>{t(lang, "protocolTitle")}</span>
              <b>
                {rationale.evaluation === "locked_holdout"
                  ? t(lang, "evaluationLocked")
                  : rationale.evaluation === "cross_validation_only"
                    ? t(lang, "evaluationCV")
                    : rationale.evaluation}
              </b>
            </div>
          </div>
          {rationale.evaluation !== "locked_holdout" && task !== "clustering" && (
            <p className="note">{t(lang, "selectionBiasNote")}</p>
          )}
        </section>
      )}

      <section className="card" id="result-diagnostics">
        <h2>{t(lang, "metricsTitle")}</h2>
        <div className="metric-cards">
          {metricKeys.map((key) => (
            <div className="metric-card" key={key}>
              <span>{labelFor(key, lang)}</span>
              <b>{fmtMetric(key, metrics[key])}</b>
            </div>
          ))}
        </div>
        {Array.isArray(metrics.discretization_bins) && (
          <p className="note">
            {t(lang, "discretizeBins")}: {(metrics.discretization_bins as string[]).join(" · ")}
          </p>
        )}

        {Object.keys(ci).length > 0 && (
          <>
            <h3>{t(lang, "confidenceInterval")}</h3>
            <p className="muted small">
              {localizeCiMethod(lang, result.confidence_intervals?.method ?? t(lang, "ciNote"))}
            </p>
            <div className="metric-cards small-cards">
              {Object.entries(ci).map(([key, iv]) => (
                <div className="metric-card" key={key}>
                  <span>{labelFor(key, lang)}</span>
                  <b>
                    {fmtMetric(key, iv.low)} – {fmtMetric(key, iv.high)}
                  </b>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="card" id="result-ranking">
        <h2>{t(lang, "rankingTitle")}</h2>
        <div className="table-scroll">
          <table className="data-table ranking-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{t(lang, "model")}</th>
                <th>{t(lang, "status")}</th>
                <th>{t(lang, "primaryMetricLabel")}</th>
                {rankKeys.map((key) => (
                  <th key={key}>{labelFor(key, lang)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.ranking.map((cand, i) => (
                <tr key={`${cand.model}-${i}`} className={cand.status === "ok" ? "" : "row-failed"}>
                  <td>{i + 1}</td>
                  <td>{cand.label ?? cand.model}</td>
                  <td>
                    <span className={`status-dot ${cand.status ?? ""}`}>{localizeStatus(lang, cand.status ?? "")}</span>
                  </td>
                  <td>{primaryCell(cand, task)}</td>
                  {rankKeys.map((key) => (
                    <td key={key}>{rankingCell(cand, key, task)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>{t(lang, "preprocessingOps")}</h2>
        {operations.length === 0 ? (
          <p className="muted small">{t(lang, "operationNone")}</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t(lang, "opDefault")}</th>
                  <th>{t(lang, "status")}</th>
                  <th>{t(lang, "protocolNote")}</th>
                </tr>
              </thead>
              <tbody>
                {operations.map((op, i) => (
                  <tr key={`${op.action}-${i}`}>
                    <td>{operationLabel(op, lang)}</td>
                    <td>{op.count ?? "—"}</td>
                    <td>
                      {op.reason ? localizeOperationReason(lang, op.reason) : ""}
                       {op.columns ? ` — ${describeColumns(op, lang)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>{t(lang, "profileTitle")}</h2>
        <div className="metric-cards">
          <div className="metric-card">
            <span>{t(lang, "rowsLabel")}</span>
            <b>{result.profile.n_rows}</b>
          </div>
          <div className="metric-card">
            <span>{t(lang, "columnsLabel")}</span>
            <b>{result.profile.n_cols}</b>
          </div>
          <div className="metric-card">
            <span>{t(lang, "missingRate")}</span>
            <b>{(result.profile.missing_rate * 100).toFixed(2)}%</b>
          </div>
          <div className="metric-card">
            <span>{t(lang, "numericCols")}</span>
            <b>{result.profile.numeric_columns}</b>
          </div>
          <div className="metric-card">
            <span>{t(lang, "catCols")}</span>
            <b>{result.profile.categorical_columns}</b>
          </div>
        </div>
      </section>

      {task === "classification" && cmMatrix.length > 0 && (
        <section className="card">
          <h2>{t(lang, "chartConfusion")}</h2>
          <ConfusionMatrixChart classes={cmClasses} matrix={cmMatrix} language={lang} />
          {perClass && (
            <>
              <h3>{t(lang, "chartPerClass")}</h3>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t(lang, "classLabel")}</th>
                      <th>{t(lang, "precision")}</th>
                      <th>{t(lang, "recall")}</th>
                      <th>{t(lang, "f1Score")}</th>
                      <th>{t(lang, "support")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(perClass).map(([name, row]) => (
                      <tr key={name}>
                        <td>{name}</td>
                        <td>{fmt(row.precision, 3)}</td>
                        <td>{fmt(row.recall, 3)}</td>
                        <td>{fmt(row["f1-score"], 3)}</td>
                        <td>{fmt(row.support, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {task === "classification" && roc && (
        <section className="card">
          <h2>{t(lang, "chartRoc")}</h2>
          <RocChart roc={roc} language={lang} />
        </section>
      )}

      {task === "regression" && regressionPoints.length > 0 && (
        <section className="card">
          <h2>{t(lang, "chartActualVsPredicted")}</h2>
          <ScatterChart points={regressionPoints} kind="predicted_vs_actual" language={lang} />
        </section>
      )}

      {task === "regression" && residuals && residuals.points.length > 0 && (
        <section className="card">
          <h2>{t(lang, "chartResiduals")}</h2>
          <ResidualChart points={residuals.points} language={lang} />
          {residuals.summary && (
            <>
              <h3>{t(lang, "residualSummary")}</h3>
              <div className="metric-cards small-cards">
                {["mean", "std", "min", "max", "skew"].map((k) => (
                  <div className="metric-card" key={k}>
                    <span>{k}</span>
                    <b>{fmt(residuals.summary?.[k], 4)}</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {task === "clustering" && pcaPoints.length > 0 && (
        <section className="card">
          <h2>{t(lang, "chartPca")}</h2>
          <ScatterChart points={pcaPoints} kind="pca_clusters" language={lang} />
          {pcaPlot?.explained_variance && (
            <p className="muted small">
              {t(lang, "chartPcaVariance")}:{" "}
              {pcaPlot.explained_variance.map((v) => `${(v * 100).toFixed(1)}%`).join(" · ")}
            </p>
          )}
        </section>
      )}

      {task === "clustering" && sweep.length > 0 && (
        <section className="card">
          <h2>{t(lang, "chartSweep")}</h2>
          <ClusterSweepChart sweep={sweep} language={lang} />
        </section>
      )}

      {result.stability && task === "clustering" && (
        <section className="card">
          <h2>{t(lang, "clusteringStability")}</h2>
          <p>
             {t(lang, "stabilitySummary").replace("{metric}", result.stability.metric).replace("{mean}", fmt(result.stability.mean, 3)).replace("{min}", fmt(result.stability.min, 3)).replace("{runs}", String(result.stability.runs))}
          </p>
        </section>
      )}

      {task === "clustering" && result.cluster_profiles && Object.keys(result.cluster_profiles).length > 0 && (
        <section className="card">
          <h2>{t(lang, "clusterProfiles")}</h2>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t(lang, "cluster")}</th>
                  {Object.keys(Object.values(result.cluster_profiles)[0]).map((f) => (
                    <th key={f}>{f}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(result.cluster_profiles).map(([cl, values]) => (
                  <tr key={cl}>
                     <td>{cl === "-1" ? t(lang, "noise") : cl}</td>
                    {Object.keys(Object.values(result.cluster_profiles!)[0]).map((f) => (
                      <td key={f}>{fmt(values[f], 3)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {importance.length > 0 && (
        <section className="card">
          <h2>{t(lang, "featureImportance")}</h2>
          <FeatureImportanceChart items={importance} />
        </section>
      )}

      <section className="card" id="result-protocol">
        <h2>{t(lang, "protocolTitle")}</h2>
        <dl className="kv protocol-kv">
          {Object.entries(result.protocol ?? {})
            .filter(([, v]) => v === null || ["string", "number", "boolean"].includes(typeof v))
            .map(([key, value]) => (
              <div className="kv-row" key={key}>
                <dt>{PROTOCOL_LABELS[key] ? t(lang, PROTOCOL_LABELS[key]) : key}</dt>
                <dd>{key === "note" ? localizeProtocolNote(lang, String(value)) : localizeProtocolValue(lang, value)}</dd>
              </div>
            ))}
        </dl>
      </section>
    </div>
  );
}
