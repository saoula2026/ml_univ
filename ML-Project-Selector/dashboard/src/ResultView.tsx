import type { AnalysisResult, Candidate, Language, MetricStat, Task } from "./api";
import { ConfusionMatrixChart, ScatterChart } from "./Charts";
import { t, type MessageKey } from "./i18n";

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
};

const PROTOCOL_LABELS: Record<string, MessageKey> = {
  strategy: "strategy",
  folds: "folds",
  rows_used: "rowsUsed",
  features_used: "featuresUsed",
  row_cap: "rowCap",
  feature_cap: "featureCap",
  note: "protocolNote",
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

function metricsFor(task: Task): string[] {
  if (task === "classification") return ["f1_macro", "accuracy", "balanced_accuracy"];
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

export function ResultView({ result, lang }: { result: AnalysisResult; lang: Language }) {
  const task = result.task;
  const metrics = result.metrics ?? {};
  const plots = result.plots ?? {};
  const ci = result.confidence_intervals?.metrics ?? {};
  const evidence = result.model?.evidence ?? null;
  const winner = result.winner ?? { model: "—" };
  const params = winner.params as Record<string, unknown> | undefined;
  const metricKeys = metricsFor(task);
  const rankKeys = rankingMetricsFor(task);
  const perClass = metrics.per_class as Record<string, Record<string, number>> | undefined;
  const cmClasses = (plots.classes as string[] | undefined) ?? [];
  const cmMatrix = (plots.matrix as number[][] | undefined) ?? [];
  const scatterPoints = (plots.points as Array<Record<string, number>> | undefined) ?? [];

  return (
    <div className="results-stack">
      <section className="card result-head">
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
        <p className="explanation">{result.explanation}</p>
      </section>

      <section className="card">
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

      <section className="card">
        <h2>{t(lang, "metricsTitle")}</h2>
        <div className="metric-cards">
          {metricKeys.map((key) => (
            <div className="metric-card" key={key}>
              <span>{labelFor(key, lang)}</span>
              <b>{fmtMetric(key, metrics[key])}</b>
            </div>
          ))}
        </div>

        {Object.keys(ci).length > 0 && (
          <>
            <h3>{t(lang, "confidenceInterval")}</h3>
            <p className="muted small">{t(lang, "ciNote")}</p>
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

      <section className="card">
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
                    <span className={`status-dot ${cand.status}`}>{cand.status}</span>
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
          <ConfusionMatrixChart classes={cmClasses} matrix={cmMatrix} />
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

      {task === "regression" && scatterPoints.length > 0 && (
        <section className="card">
          <h2>{t(lang, "chartActualVsPredicted")}</h2>
          <ScatterChart points={scatterPoints} kind="predicted_vs_actual" language={lang} />
        </section>
      )}

      {task === "clustering" && scatterPoints.length > 0 && (
        <section className="card">
          <h2>{t(lang, "chartPca")}</h2>
          <ScatterChart points={scatterPoints} kind="pca_clusters" language={lang} />
        </section>
      )}

      <section className="card">
        <h2>{t(lang, "protocolTitle")}</h2>
        <dl className="kv protocol-kv">
          {Object.entries(result.protocol ?? {})
            .filter(([, v]) => v === null || ["string", "number", "boolean"].includes(typeof v))
            .map(([key, value]) => (
              <div className="kv-row" key={key}>
                <dt>{PROTOCOL_LABELS[key] ? t(lang, PROTOCOL_LABELS[key]) : key}</dt>
                <dd>{String(value)}</dd>
              </div>
            ))}
        </dl>
      </section>
    </div>
  );
}
