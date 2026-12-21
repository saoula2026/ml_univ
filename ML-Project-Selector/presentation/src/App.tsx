import { lazy, Suspense, useMemo, useState } from "react";

// Recharts is heavy (~400 kB): load it only when the leaderboard renders.
const LeaderboardChart = lazy(() => import("./LeaderboardChart"));
import type { ExperimentRecord } from "./types";
import rawData from "./data/generated/experiments.json";
import type { ExperimentExport } from "./types";

const data = rawData as unknown as ExperimentExport;

const LABEL_FIX: Record<string, string> = {
  Kmeans: "K-Means",
  Agglomerative: "Hierarchical (Agglomerative)",
  Dbscan: "DBSCAN",
};

const fmt = (v: unknown, digits = 4): string => {
  if (v === null || v === undefined) return "—";
  if (typeof v === "number")
    return Number.isInteger(v) ? String(v) : v.toFixed(digits);
  return String(v);
};

function primaryOf(r: ExperimentRecord): number | null {
  return r.primary_score ?? null;
}

/** Display order only: backend `rank` decides (brief §10). The frontend
 *  never re-ranks or re-scores scientific results. */
function ranked(records: ExperimentRecord[]): ExperimentRecord[] {
  return [...records].sort(
    (a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER),
  );
}

function ProfilePanel({ datasetKey }: { datasetKey: string }) {
  const p = data.profiles?.[datasetKey];
  if (!p)
    return (
      <section className="panel">
        <h2>Dataset profile</h2>
        <div className="empty">No profile in this export — regenerate with the Python engine.</div>
      </section>
    );
  return (
    <section className="panel">
      <h2>
        Dataset profile — evidence before training
        <small className="hint"> computed by the profiling stage (brief §6); warnings below are evidence, not verdicts</small>
      </h2>
      <div className="metrics">
        <div className="metric"><span>Missing rate</span><b>{fmt(p.missing_rate)}</b></div>
        <div className="metric"><span>Duplicate rows</span><b>{fmt(p.duplicate_rows)}</b></div>
        <div className="metric"><span>Constant features</span><b>{p.constant_features.length ? p.constant_features.join(", ") : "none"}</b></div>
        <div className="metric"><span>Scale disparity (std ratio)</span><b>{p.scale_disparity_std_ratio === null ? "—" : fmt(p.scale_disparity_std_ratio, 1) + "×"}</b></div>
        {p.classification && (
          <>
            <div className="metric"><span>Classes</span><b>{p.classification.n_classes}</b></div>
            <div className="metric"><span>Imbalance (max/min)</span><b>{fmt(p.classification.imbalance_ratio_max_min, 2)}</b></div>
            <div className="metric"><span>5-fold stratified feasible</span><b>{p.classification.stratification_feasible_5fold ? "yes" : "no"}</b></div>
          </>
        )}
        {p.regression && (
          <>
            <div className="metric"><span>Target skew</span><b>{fmt(p.regression.target.skew, 3)}</b></div>
            <div className="metric"><span>Target range</span><b>{fmt(p.regression.target.min, 0)}–{fmt(p.regression.target.max, 0)}</b></div>
            <div className="metric"><span>|z|&gt;3 targets</span><b>{fmt(p.regression.target.n_extreme_abs_z_gt_3)}</b></div>
          </>
        )}
      </div>
      {p.classification && (
        <p className="muted">Class counts: {Object.entries(p.classification.class_counts).map(([k, v]) => `class ${k}: ${v}`).join(" · ")}</p>
      )}
      {p.regression && (
        <p className="muted">
          Strongest feature→target correlations:{" "}
          {p.regression.top_feature_target_correlations.map((c) => `${c.feature} (r=${fmt(c.r, 3)})`).join(" · ")}
        </p>
      )}
      {p.clustering && <p className="muted">{p.clustering.note}</p>}
      {p.top_feature_correlations.length > 0 && (
        <p className="muted">
          Strongest feature–feature correlations (correlation ≠ proof of linearity):{" "}
          {p.top_feature_correlations.map((c) => `${c.a}–${c.b} (r=${fmt(c.r, 3)})`).join(" · ")}
        </p>
      )}
      {p.warnings.map((w) => (
        <p className="warn" key={w}>⚠ {w}</p>
      ))}
      <details>
        <summary>Per-feature statistics ({p.feature_stats.length} features)</summary>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Feature</th><th>Mean</th><th>Std</th><th>Min</th><th>Max</th><th>Skew</th></tr></thead>
            <tbody>
              {p.feature_stats.map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td><td>{fmt(s.mean)}</td><td>{fmt(s.std)}</td>
                  <td>{fmt(s.min)}</td><td>{fmt(s.max)}</td><td>{fmt(s.skew, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

const KEY_PARAMS = [
  "alpha", "C", "gamma", "n_estimators", "max_depth", "min_samples_leaf",
  "n_neighbors", "kernel", "criterion", "n_clusters", "linkage", "eps",
  "min_samples", "max_iter", "tol", "hidden_layer_sizes", "weights",
];

function Hyperparams({ rec }: { rec: ExperimentRecord }) {
  const all = rec.model.hyperparameters ?? {};
  const shown = Object.entries(all).filter(([k]) => KEY_PARAMS.includes(k));
  if (shown.length === 0)
    return <p className="muted">Library defaults (see record for full configuration).</p>;
  return (
    <div className="chips">
      {shown.map(([k, v]) => (
        <span className="chip" key={k}>
          <b>{k}</b> = {fmt(v)}
        </span>
      ))}
    </div>
  );
}

function ConfusionMatrix({ rec }: { rec: ExperimentRecord }) {
  const cm = rec.metrics_holdout?.confusion_matrix;
  const classes = rec.metrics_holdout?.classes;
  if (!cm || !classes) return null;
  const max = Math.max(...cm.flat(), 1);
  return (
    <div>
      <h4>Confusion matrix (locked holdout)</h4>
      <table className="cm">
        <thead>
          <tr>
            <th>actual \\ pred</th>
            {classes.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cm.map((row, i) => (
            <tr key={i}>
              <th>{classes[i]}</th>
              {row.map((v, j) => (
                <td
                  key={j}
                  style={{ background: `rgba(56,189,248,${0.08 + (0.75 * v) / max})` }}
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  const datasets = useMemo(() => {
    const seen = new Map<string, ExperimentRecord[]>();
    for (const r of data.records) {
      const arr = seen.get(r.dataset_key) ?? [];
      arr.push(r);
      seen.set(r.dataset_key, arr);
    }
    return [...seen.entries()];
  }, []);

  const [datasetKey, setDatasetKey] = useState(datasets[0]?.[0] ?? "");
  const records = useMemo(
    () => ranked(datasets.find(([k]) => k === datasetKey)?.[1] ?? []),
    [datasets, datasetKey],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    records.find((r) => r.experiment_id === selectedId) ?? records[0];
  const top = records[0];
  const primaryMetric = top?.validation.primary_metric ?? "—";
  const task = top?.task ?? "—";
  const chartData = records
    .filter((r) => primaryOf(r) !== null)
    .map((r, i) => ({
      name: LABEL_FIX[r.model.label] ?? r.model.label,
      value: Number(primaryOf(r)),
      rank: i,
    }));

  return (
    <div className="page">
      <header className="hero">
        <p className="eyebrow">University ML Project · Live Experiment Dashboard</p>
        <h1>Intelligent ML Algorithm Selector</h1>
        <p className="lede">
          Every number below comes from a real run of the Python ML engine
          (leakage-safe pipelines, cross-validation on training data only, one
          locked holdout evaluation). Nothing here is illustrative.
        </p>
        <div className="hero-meta">
          <span>{data.n_ok}/{data.n_records} experiments ok</span>
          <span>generated {new Date(data.generated_at).toLocaleString()}</span>
          <span>
            scikit-learn {data.environment.scikit_learn} · Python{" "}
            {data.environment.python}
          </span>
          <span>
            git {data.git.branch ?? "—"} @ {data.git.commit ?? "—"}
          </span>
        </div>
      </header>

      <nav className="tabs" aria-label="Dataset selector">
        {datasets.map(([key, recs]) => (
          <button
            key={key}
            aria-pressed={key === datasetKey}
            className={key === datasetKey ? "tab active" : "tab"}
            onClick={() => {
              setDatasetKey(key);
              setSelectedId(null);
            }}
          >
            {recs[0].dataset_label}
            <small>{recs[0].task}</small>
          </button>
        ))}
      </nav>

      {top && (
        <>
          <section className="cards">
            <div className="card">
              <span>Dataset</span>
              <b>
                {top.dataset.n_samples} × {top.dataset.n_features}
              </b>
              <small>fingerprint {top.dataset.fingerprint_sha256_16}</small>
            </div>
            <div className="card">
              <span>Task / primary metric</span>
              <b>
                {task} · {primaryMetric}
              </b>
              <small>
                {task === "regression"
                  ? "lower is better"
                  : "higher is better"}
              </small>
            </div>
            <div className="card">
              <span>Best model</span>
              <b>{LABEL_FIX[top.model.label] ?? top.model.label}</b>
              <small>{primaryMetric} = {fmt(primaryOf(top))}</small>
            </div>
            <div className="card">
              <span>Features</span>
              <b className="feats">{top.dataset.feature_names.join(", ")}</b>
            </div>
          </section>

          <ProfilePanel datasetKey={datasetKey} />

          <section className="panel">
            <h2>
              Leaderboard — {top.dataset_label}
              <small className="hint">
                {" "}
                ranked by {primaryMetric}; ties within tolerance are flagged,
                not hidden
              </small>
            </h2>
            <div className="chart">
              <Suspense fallback={<p className="muted">Loading chart…</p>}>
                <LeaderboardChart
                  chartData={chartData}
                  task={task}
                  primaryMetric={primaryMetric}
                  fmt={fmt}
                />
              </Suspense>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Model</th>
                    <th>{primaryMetric} (holdout)</th>
                    <th>CV mean ± std</th>
                    <th>Preprocessing</th>
                    <th>Fit+search (s)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, i) => {
                    const cv = r.cv?.[primaryMetric];
                    return (
                      <tr
                        key={r.experiment_id}
                        className={selected?.experiment_id === r.experiment_id ? "sel" : ""}
                        onClick={() => setSelectedId(r.experiment_id)}
                      >
                        <td>{r.rank ?? "—"}</td>
                        <td>
                          <b>{LABEL_FIX[r.model.label] ?? r.model.label}</b>
                          {r.tied_with_best && (
                            <span className="tie">≈ tied with best</span>
                          )}
                        </td>
                        <td>{r.status === "ok" ? fmt(primaryOf(r)) : "—"}</td>
                        <td>
                          {cv ? `${fmt(cv.mean)} ± ${fmt(cv.std, 4)}` : "n/a (clustering)"}
                        </td>
                        <td>{r.preprocessing?.steps.join(" → ") ?? "—"}</td>
                        <td>
                          {fmt(
                            r.execution?.search_and_fit_seconds ??
                              r.execution?.fit_seconds,
                            2,
                          )}
                        </td>
                        <td>
                          {r.status === "ok" ? (
                            <span className="ok">ok</span>
                          ) : (
                            <span className="bad" title={r.error ?? ""}>failed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {selected && (
            <section className="panel detail">
              <h2>
                {LABEL_FIX[selected.model.label] ?? selected.model.label}
                <small className="hint"> click a leaderboard row to inspect</small>
              </h2>
              {selected.status !== "ok" ? (
                <div className="empty">
                  <b>This experiment failed — no score is shown.</b>
                  <pre>{selected.error}</pre>
                </div>
              ) : (
                <>
                  <div className="metrics">
                    {Object.entries(selected.metrics_holdout ?? {})
                      .filter(([k]) => !["confusion_matrix", "classes", "cluster_sizes"].includes(k))
                      .map(([k, v]) => (
                        <div className="metric" key={k}>
                          <span>{k}</span>
                          <b>{fmt(v)}</b>
                        </div>
                      ))}
                  </div>

                  <h4>Hyperparameters actually used</h4>
                  <Hyperparams rec={selected} />

                  <h4>Search space explored (CV on training folds only)</h4>
                  {selected.search_space && Object.keys(selected.search_space).length > 0 ? (
                    <div className="chips">
                      {Object.entries(selected.search_space).map(([k, vals]) => (
                        <span className="chip" key={k}>
                          <b>{k}</b> ∈ {"{"}{(vals as unknown[]).map((v) => fmt(v)).join(", ")}{"}"}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="muted">No grid search for this model — fixed course configuration (see hyperparameters above).</p>
                  )}
                  <p className="muted">
                    Probability estimates:{" "}
                    <b>{selected.model_meta?.probabilities ? "available" : "not available for this model"}</b>
                    {selected.model_meta?.diagnostics && <> · Diagnostics: {selected.model_meta.diagnostics}</>}
                  </p>
                  {selected.model_meta?.limitations && (
                    <p className="muted"><b>Known limitations:</b> {selected.model_meta.limitations}</p>
                  )}

                  <h4>Validation protocol</h4>
                  <p className="muted">{selected.validation.strategy}</p>
                  <p className="muted">
                    Preprocessing: {selected.preprocessing?.steps.join(" → ")} —
                    fitted inside each training fold only (no leakage).
                  </p>

                  {selected.cv?.[primaryMetric]?.per_fold && (
                    <>
                      <h4>Cross-validation folds ({primaryMetric})</h4>
                      <div className="folds">
                        {selected.cv[primaryMetric].per_fold!.map((v, i) => (
                          <span className="chip" key={i}>
                            fold {i + 1}: <b>{fmt(v)}</b>
                          </span>
                        ))}
                      </div>
                    </>
                  )}

                  {selected.task === "clustering" && selected.parameter_sweep && (
                    <details>
                      <summary>Parameter sweep explored ({selected.parameter_sweep.length} configs)</summary>
                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              {Object.keys(selected.parameter_sweep[0]).map((k) => (
                                <th key={k}>{k}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {selected.parameter_sweep.map((row, i) => (
                              <tr key={i}>
                                {Object.values(row).map((v, j) => (
                                  <td key={j}>{fmt(v)}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}

                  {selected.metrics_holdout?.cluster_sizes && (
                    <p className="muted">
                      Cluster sizes:{" "}
                      {Object.entries(selected.metrics_holdout.cluster_sizes)
                        .map(([k, v]) => `${k === "-1" ? "noise" : "cluster " + k}: ${v}`)
                        .join(" · ")}
                    </p>
                  )}

                  <ConfusionMatrix rec={selected} />

                  <footer className="provenance">
                    <b>Provenance</b>
                    <span>experiment_id: {selected.experiment_id}</span>
                    <span>dataset fingerprint: {selected.dataset.fingerprint_sha256_16}</span>
                    <span>seed: {selected.random_seed}</span>
                    <span>run at: {new Date(selected.timestamp_utc).toLocaleString()}</span>
                    <span>
                      execution: {JSON.stringify(selected.execution ?? {})}
                    </span>
                  </footer>
                </>
              )}
            </section>
          )}

          <section className="panel notes">
            <h2>How to read this honestly</h2>
            <ul>
              <li>
                Classification is ranked by <b>F1-macro</b> (not accuracy alone);
                regression by <b>RMSE</b>; clustering by <b>silhouette</b> with
                Davies–Bouldin / Calinski–Harabasz reported alongside — no
                blended composite score is invented.
              </li>
              <li>
                Models within tolerance of the best are flagged “≈ tied” instead
                of declaring a fake winner.
              </li>
              <li>
                Holdout results were computed once, after CV selection on the
                training part only. Re-run the engine with{" "}
                <code>python scripts/run_experiments.py</code> to regenerate
                this exact dashboard data.
              </li>
              <li>
                Profiling comes <b>before</b> training: missingness, duplicates,
                class balance and scale differences decide which preprocessing
                is justified per model family — not one blind recipe for all.
              </li>
              <li>
                Clustering caution: on Iris, silhouette argmax picks k=2 while
                TP4's elbow reading picked k=3. Both diagnostics are recorded
                in the sweep (silhouette + inertia) so the choice is auditable
                — an elbow is a heuristic, not a proof.
              </li>
              <li>
                This is a governed benchmark of the course algorithms — not yet
                a meta-learning system. Learning to predict the best algorithm
                from dataset characteristics is the future research stage.
              </li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
