import { useEffect, useRef, useState } from "react";
import {
  analyzeSupervised,
  analyzeUnsupervised,
  computeEda,
  getHealth,
  previewFile,
  recommendFile,
  validateConfig,
  type AnalysisResult,
  type EdaResult,
  type HealthResult,
  type Language,
  type Mode,
  type PreviewResult,
  type Recommendation,
  type SupervisedTask,
  type ValidationResult,
} from "./api";
import { EdaView } from "./EdaView";
import { t, type MessageKey } from "./i18n";
import { ResultView } from "./ResultView";

function humanBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

const CONFIDENCE_KEYS: Record<string, MessageKey> = {
  high: "confidenceHigh",
  medium: "confidenceMedium",
  low: "confidenceLow",
};

function confidenceLabel(lang: Language, label: string): string {
  const key = CONFIDENCE_KEYS[label];
  return key ? t(lang, key) : label;
}

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [health, setHealth] = useState<"checking" | "ok" | "offline">("checking");
  const [healthInfo, setHealthInfo] = useState<HealthResult | null>(null);

  const [mode, setMode] = useState<Mode | null>(null);
  const [task, setTask] = useState<SupervisedTask>("classification");
  const [target, setTarget] = useState("");
  const [discretize, setDiscretize] = useState(false);
  const [nBins, setNBins] = useState(4);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [inputKey, setInputKey] = useState(0);

  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [recommendAccepted, setRecommendAccepted] = useState(false);

  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [validating, setValidating] = useState(false);

  const [eda, setEda] = useState<EdaResult | null>(null);
  const [edaLoading, setEdaLoading] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileToken = useRef(0);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((h) => {
        if (cancelled) return;
        setHealthInfo(h);
        setHealth(h.status === "ok" ? "ok" : "offline");
      })
      .catch(() => {
        if (!cancelled) setHealth("offline");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleFile(f: File | null) {
    const token = ++fileToken.current;
    setError(null);
    setResult(null);
    setPreview(null);
    setRecommendation(null);
    setRecommendAccepted(false);
    setValidation(null);
    setEda(null);
    setMode(null);
    setTask("classification");
    setTarget("");
    setDiscretize(false);
    setNBins(4);
    setUploadProgress(null);
    setFile(f);
    if (!f) return;
    setPreviewing(true);
    try {
      const p = await previewFile(f, (fraction) => setUploadProgress(fraction));
      if (token !== fileToken.current) return;
      setPreview(p);
      setPreviewing(false);
      setRecommendLoading(true);
      recommendFile(f)
        .then((rec) => {
          if (token === fileToken.current) setRecommendation(rec);
        })
        .catch(() => {
          if (token === fileToken.current) setRecommendation(null);
        })
        .finally(() => {
          if (token === fileToken.current) setRecommendLoading(false);
        });
    } catch (e) {
      if (token !== fileToken.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setFile(null);
      setPreviewing(false);
    } finally {
      if (token === fileToken.current) setUploadProgress(null);
    }
  }

  // Bounded EDA runs after preview and re-runs when the target changes (target is excluded).
  useEffect(() => {
    if (!file || !preview) return;
    const token = fileToken.current;
    let cancelled = false;
    setEdaLoading(true);
    const handle = window.setTimeout(() => {
      computeEda(file, target || null)
        .then((out) => {
          if (!cancelled && token === fileToken.current) setEda(out);
        })
        .catch(() => {
          if (!cancelled && token === fileToken.current) setEda(null);
        })
        .finally(() => {
          if (!cancelled && token === fileToken.current) setEdaLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [file, preview, target]);

  // Configuration validation (typed errors and warnings) with debounce.
  useEffect(() => {
    if (!file || !preview) return;
    if (!mode) {
      setValidation(null);
      return;
    }
    if (mode === "supervised" && !target) {
      setValidation(null);
      return;
    }
    const token = fileToken.current;
    let cancelled = false;
    setValidating(true);
    const handle = window.setTimeout(() => {
      validateConfig(
        file,
        mode,
        mode === "supervised" ? task : null,
        mode === "supervised" ? target : null,
        mode === "supervised" ? discretize : false,
        nBins,
      )
        .then((v) => {
          if (!cancelled && token === fileToken.current) setValidation(v);
        })
        .catch(() => {
          if (!cancelled && token === fileToken.current) setValidation(null);
        })
        .finally(() => {
          if (!cancelled && token === fileToken.current) setValidating(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [file, preview, mode, task, target, discretize, nBins]);

  function markManual() {
    setRecommendAccepted(false);
    setResult(null);
  }

  function acceptRecommendation() {
    if (!recommendation) return;
    setResult(null);
    setError(null);
    setRecommendAccepted(true);
    if (recommendation.task === "clustering") {
      setMode("unsupervised");
      setTarget("");
      setDiscretize(false);
      return;
    }
    setMode("supervised");
    const recTask: SupervisedTask =
      recommendation.task === "regression" ? "regression" : "classification";
    setTask(recTask);
    setTarget(recommendation.target ?? "");
    setDiscretize(false);
  }

  function reset() {
    fileToken.current += 1;
    setMode(null);
    setTask("classification");
    setTarget("");
    setDiscretize(false);
    setNBins(4);
    setFile(null);
    setPreview(null);
    setRecommendation(null);
    setRecommendAccepted(false);
    setValidation(null);
    setEda(null);
    setResult(null);
    setError(null);
    setInputKey((k) => k + 1);
  }

  const blocked = validation !== null && !validation.ok;
  const breakdownCount = validation?.errors.length ?? 0;
  const warningsCount = validation?.warnings.length ?? 0;
  const discretizeOption = validation?.options?.discretize;
  const discretizeAvailable = Boolean(discretizeOption?.available);
  const allowedBins = discretizeOption?.allowed_bins ?? [3, 4, 5];

  async function run() {
    setError(null);
    if (!file) {
      setError(t(lang, "chooseFileFirst"));
      return;
    }
    if (!mode) {
      setError(t(lang, "chooseModeFirst"));
      return;
    }
    if (mode === "supervised" && !target) {
      setError(t(lang, "chooseTargetFirst"));
      return;
    }
    if (blocked) {
      setError(validation?.errors.map((e) => e.message).join(" ") || t(lang, "validateBlocked"));
      return;
    }
    setAnalyzing(true);
    setResult(null);
    try {
      const r =
        mode === "supervised"
          ? await analyzeSupervised(file, task, target, lang, discretize, nBins)
          : await analyzeUnsupervised(file, lang);
      setResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAnalyzing(false);
    }
  }

  const shownColumns = preview?.preview.shown_columns ?? preview?.columns.map((c) => c.name) ?? [];
  const headRows = preview?.preview.head ?? preview?.head ?? [];
  const tailRows = preview?.preview.tail ?? [];
  const parseInfo = preview?.preview.parse ?? preview?.file.parse;
  const paragraphStyle = { marginTop: 8 };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>{t(lang, "appTitle")}</h1>
          <p>{t(lang, "appSubtitle")}</p>
        </div>
        <div className="topbar-actions">
          <span className={`pill ${health}`}>
            {health === "ok"
              ? t(lang, "apiConnected")
              : health === "checking"
                ? "…"
                : t(lang, "apiOffline")}
          </span>
          {healthInfo && health === "ok" && (
            <span className={`pill ${healthInfo.meta_model_loaded ? "ok" : "warn"}`}>
              {healthInfo.meta_model_loaded
                ? t(lang, "modelLoaded")
                : t(lang, "modelMissing")}
            </span>
          )}
          <div className="lang-switch" role="group" aria-label={t(lang, "language")}>
            <button
              type="button"
              className={lang === "en" ? "active" : ""}
              onClick={() => setLang("en")}
            >
              English
            </button>
            <button
              type="button"
              className={lang === "ar" ? "active" : ""}
              onClick={() => setLang("ar")}
            >
              العربية
            </button>
          </div>
        </div>
      </header>

      <main className="layout">
        <div className="config-col">
          <section className="card">
            <h2>{t(lang, "step1")}</h2>
            <p className="muted small">{t(lang, "chooseModeHint")}</p>
            <div className="mode-grid">
              <button
                type="button"
                className={`mode-card ${mode === "supervised" ? "selected" : ""}`}
                aria-pressed={mode === "supervised"}
                onClick={() => {
                  setMode("supervised");
                  markManual();
                  setError(null);
                }}
              >
                <strong>{t(lang, "supervised")}</strong>
                <span>{t(lang, "supervisedDesc")}</span>
              </button>
              <button
                type="button"
                className={`mode-card ${mode === "unsupervised" ? "selected" : ""}`}
                aria-pressed={mode === "unsupervised"}
                onClick={() => {
                  setMode("unsupervised");
                  setTarget("");
                  setDiscretize(false);
                  markManual();
                  setError(null);
                }}
              >
                <strong>{t(lang, "unsupervised")}</strong>
                <span>{t(lang, "unsupervisedDesc")}</span>
              </button>
            </div>

            {mode === "supervised" && (
              <div className="form-grid">
                <div className="field">
                  <span className="field-label">{t(lang, "task")}</span>
                  <div className="segmented" role="group" aria-label={t(lang, "task")}>
                    {(["classification", "regression"] as SupervisedTask[]).map((tk) => (
                      <button
                        key={tk}
                        type="button"
                        className={task === tk ? "active" : ""}
                        onClick={() => {
                          setTask(tk);
                          setDiscretize(false);
                          markManual();
                        }}
                      >
                        {t(lang, tk)}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="field">
                  <span className="field-label">{t(lang, "target")}</span>
                  <select
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      setDiscretize(false);
                      markManual();
                    }}
                    disabled={!preview}
                  >
                    <option value="">{t(lang, "targetPlaceholder")}</option>
                    {preview?.columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <small className="muted">{t(lang, "targetHint")}</small>
                </label>

                {(discretizeAvailable || discretize) && (
                  <div className="discretize-box">
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={discretize}
                        onChange={(e) => {
                          setDiscretize(e.target.checked);
                          setResult(null);
                        }}
                      />
                      <span>{t(lang, "discretizeEnable")}</span>
                    </label>
                    {discretize && (
                      <label className="field">
                        <span className="field-label">{t(lang, "discretizeBins")}</span>
                        <select
                          value={nBins}
                          onChange={(e) => {
                            setNBins(Number(e.target.value));
                            setResult(null);
                          }}
                        >
                          {allowedBins.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                        <small className="muted">{t(lang, "discretizeHint")}</small>
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}
            {mode === "unsupervised" && (
              <p className="note">{t(lang, "unsupervisedNoTarget")}</p>
            )}

            {validating && <p className="note">{t(lang, "validateChecking")}</p>}
            {blocked && validation && (
              <div className="alert" role="alert" style={paragraphStyle}>
                <strong>{t(lang, "validateBlocked")}</strong>
                <ul className="issue-list">
                  {validation.errors.map((e, i) => (
                    <li key={`${e.code}-${i}`}>{e.message}</li>
                  ))}
                </ul>
              </div>
            )}
            {warningsCount > 0 && validation && (
              <div className="warn-box">
                <strong>{t(lang, "validateWarnings")}</strong>
                <ul className="issue-list">
                  {validation.warnings.map((w, i) => (
                    <li key={`${w.code}-${i}`}>{w.message}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card">
            <h2>{t(lang, "step2")}</h2>
            <p className="muted small">{t(lang, "uploadHint")}</p>
            <div className="upload-row">
              <label className="file-button">
                {t(lang, "chooseFile")}
                <input
                  key={inputKey}
                  className="visually-hidden"
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv"
                  onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <span className="file-name">{file ? file.name : t(lang, "noFile")}</span>
            </div>
            {uploadProgress !== null && (
              <div className="progress-wrap" aria-label={t(lang, "uploadProgress")}>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.round(uploadProgress * 100)}%` }}
                  />
                </div>
                <span className="muted small">
                  {Math.round(uploadProgress * 100)}% · {t(lang, "uploadProgress")}
                </span>
              </div>
            )}
            {previewing && (
              <p className="note">
                {uploadProgress !== null && uploadProgress >= 1
                  ? t(lang, "uploadParsing")
                  : t(lang, "previewing")}
              </p>
            )}
            {preview && (
              <>
                <div className="file-meta">
                  <span>
                    {t(lang, "rowsLabel")}: <b>{preview.file.rows_in_file}</b>
                  </span>
                  <span>
                    {t(lang, "columnsLabel")}: <b>{preview.file.columns_in_file}</b>
                  </span>
                  <span>
                    {t(lang, "sizeLabel")}: <b>{humanBytes(preview.file.bytes)}</b>
                  </span>
                </div>

                {parseInfo && (
                  <div className="parse-box">
                    <h3>{t(lang, "previewParse")}</h3>
                    <div className="parse-grid">
                      <span>
                        {t(lang, "previewEncoding")}: <b>{parseInfo.encoding}</b>
                      </span>
                      <span>
                        {t(lang, "previewDelimiter")}: <b>{parseInfo.delimiter}</b>
                      </span>
                    </div>
                    {Object.keys(parseInfo.missing_tokens).length > 0 && (
                      <p className="small">
                        {t(lang, "previewMissingTokens")}:{" "}
                        {Object.entries(parseInfo.missing_tokens)
                          .slice(0, 8)
                          .map(([col, tokens]) =>
                            `${col} (${Object.entries(tokens)
                              .map(([tok, n]) => `${tok}: ${n}`)
                              .join(", ")})`,
                          )
                          .join(" · ")}
                      </p>
                    )}
                    {parseInfo.mixed_type_columns.length > 0 && (
                      <ul className="issue-list small">
                        {parseInfo.mixed_type_columns.map((m) => (
                          <li key={m.column}>
                            {m.column}: {(m.numeric_parse_rate * 100).toFixed(0)}% numeric-looking values
                          </li>
                        ))}
                      </ul>
                    )}
                    {parseInfo.warnings.length > 0 ? (
                      <ul className="issue-list small">
                        {parseInfo.warnings.map((w, i) => (
                          <li key={`${w.code}-${i}`}>{w.message}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted small">{t(lang, "previewNoWarnings")}</p>
                    )}
                  </div>
                )}

                <h3>{t(lang, "previewHead")}</h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {shownColumns.map((name) => (
                          <th key={name}>{name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {headRows.map((row, i) => (
                        <tr key={i}>
                          {shownColumns.map((name) => {
                            const v = row[name];
                            return (
                              <td key={name}>
                                {v === null || v === undefined ? "—" : String(v)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {(preview.preview.omitted_rows > 0 || tailRows.length > 0) && (
                  <>
                    {preview.preview.omitted_rows > 0 && (
                      <p className="muted small" style={paragraphStyle}>
                        {preview.preview.omitted_rows} {t(lang, "previewOmitted")}
                      </p>
                    )}
                    {tailRows.length > 0 && (
                      <>
                        <h3>{t(lang, "previewTail")}</h3>
                        <div className="table-scroll">
                          <table className="data-table">
                            <thead>
                              <tr>
                                {shownColumns.map((name) => (
                                  <th key={name}>{name}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {tailRows.map((row, i) => (
                                <tr key={i}>
                                  {shownColumns.map((name) => {
                                    const v = row[name];
                                    return (
                                      <td key={name}>
                                        {v === null || v === undefined ? "—" : String(v)}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </>
                )}
                {preview.preview.truncated_columns && (
                  <p className="muted small" style={paragraphStyle}>
                    +{preview.preview.omitted_columns.length} {t(lang, "previewTruncated")}
                  </p>
                )}

                <h3>{t(lang, "columnProfile")}</h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t(lang, "colName")}</th>
                        <th>{t(lang, "colType")}</th>
                        <th>{t(lang, "colMissing")}</th>
                        <th>{t(lang, "colUnique")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.columns.map((c) => (
                        <tr key={c.name}>
                          <td>{c.name}</td>
                          <td>{c.dtype}</td>
                          <td>
                            {c.missing} ({c.missing_rate.toFixed(1)}%)
                          </td>
                          <td>{c.unique}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {preview && (recommendLoading || recommendation) && (
            <section className="card recommendation-card" aria-live="polite">
              <div className="section-head">
                <h2>{t(lang, "recommendTitle")}</h2>
                {recommendation && (
                  <span className={`badge ${recommendAccepted ? "strong" : "soft"}`}>
                    {recommendAccepted
                      ? t(lang, "recommendAccepted")
                      : t(lang, "manualOverride")}
                  </span>
                )}
              </div>
              <p className="muted small">{t(lang, "recommendAdvisory")}</p>
              {recommendLoading && !recommendation && (
                <p className="note">{t(lang, "recommendWaiting")}</p>
              )}
              {recommendation && (
                <>
                  <div className="recommend-grid">
                    <div className="metric-card">
                      <span>{t(lang, "taskLabel")}</span>
                      <b>
                        {recommendation.task === "clustering"
                          ? t(lang, "unsupervised")
                          : t(lang, recommendation.task === "regression" ? "regression" : "classification")}
                      </b>
                    </div>
                    <div className="metric-card">
                      <span>{t(lang, "recommendTarget")}</span>
                      <b>
                        {recommendation.target ?? t(lang, "recommendNoTarget")}
                      </b>
                    </div>
                    <div className="metric-card">
                      <span>{t(lang, "recommendConfidence")}</span>
                      <b>{confidenceLabel(lang, recommendation.confidence_label)}</b>
                    </div>
                  </div>
                  <p className="small" style={paragraphStyle}>{recommendation.reason}</p>
                  {recommendation.candidates.length > 0 && (
                    <>
                      <h3>{t(lang, "recommendReasons")}</h3>
                      <ul className="candidate-list">
                        {recommendation.candidates.slice(0, 3).map((c) => (
                          <li key={c.column}>
                            <div className="candidate-head">
                              <b>{c.column}</b>
                              <span className="muted small">
                                {c.task} · {confidenceLabel(lang, c.confidence_label)}
                              </span>
                            </div>
                            <span className="muted small">{c.reasons.slice(0, 2).join(" · ")}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  <div className="run-row" style={paragraphStyle}>
                    <button type="button" className="primary" onClick={acceptRecommendation}>
                      {t(lang, "recommendAccept")}
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => {
                        setRecommendAccepted(false);
                      }}
                    >
                      {t(lang, "recommendKeepManual")}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          <section className="card">
            <h2>{t(lang, "step3")}</h2>
            <div className="run-row">
              <button
                type="button"
                className="primary"
                onClick={run}
                disabled={analyzing || previewing || validating || blocked}
              >
                {analyzing ? t(lang, "running") : t(lang, "runAnalysis")}
              </button>
              <button
                type="button"
                className="ghost"
                onClick={reset}
                disabled={analyzing}
              >
                {t(lang, "reset")}
              </button>
            </div>
          </section>

          {error && (
            <div className="alert" role="alert">
              <strong>{t(lang, "errorTitle")}</strong>
              <span>{error}</span>
              {breakdownCount > 0 && <span className="small">{t(lang, "validateBlocked")}</span>}
            </div>
          )}
        </div>

        <div className="results-col">
          {result ? (
            <ResultView result={result} lang={lang} />
          ) : eda ? (
            <EdaView eda={eda} lang={lang} />
          ) : edaLoading ? (
            <section className="card empty-results">
              <h2>{t(lang, "edaTitle")}</h2>
              <p className="muted">{t(lang, "edaLoading")}</p>
            </section>
          ) : (
            <section className="card empty-results">
              <h2>{t(lang, "results")}</h2>
              <p className="muted">{t(lang, "noResults")}</p>
            </section>
          )}
          <footer className="footer-note">{t(lang, "footerNote")}</footer>
        </div>
      </main>
    </div>
  );
}
