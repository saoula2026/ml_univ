import { useEffect, useState } from "react";
import {
  analyzeSupervised,
  analyzeUnsupervised,
  getHealth,
  previewFile,
  type AnalysisResult,
  type HealthResult,
  type Language,
  type Mode,
  type PreviewResult,
  type SupervisedTask,
} from "./api";
import { t } from "./i18n";
import { ResultView } from "./ResultView";

function humanBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [health, setHealth] = useState<"checking" | "ok" | "offline">("checking");
  const [healthInfo, setHealthInfo] = useState<HealthResult | null>(null);

  const [mode, setMode] = useState<Mode | null>(null);
  const [task, setTask] = useState<SupervisedTask>("classification");
  const [target, setTarget] = useState("");

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    setError(null);
    setResult(null);
    setPreview(null);
    setTarget("");
    setFile(f);
    if (!f) return;
    setPreviewing(true);
    try {
      const p = await previewFile(f);
      setPreview(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setFile(null);
    } finally {
      setPreviewing(false);
    }
  }

  function reset() {
    setMode(null);
    setTask("classification");
    setTarget("");
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setInputKey((k) => k + 1);
  }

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
    setAnalyzing(true);
    setResult(null);
    try {
      const r =
        mode === "supervised"
          ? await analyzeSupervised(file, task, target, lang)
          : await analyzeUnsupervised(file, lang);
      setResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAnalyzing(false);
    }
  }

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
                  setResult(null);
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
                  setResult(null);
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
                          setResult(null);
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
                      setResult(null);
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
              </div>
            )}
            {mode === "unsupervised" && (
              <p className="note">{t(lang, "unsupervisedNoTarget")}</p>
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
            {previewing && <p className="note">{t(lang, "previewing")}</p>}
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
                <h3>{t(lang, "firstRows")}</h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {preview.columns.map((c) => (
                          <th key={c.name}>{c.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.head.map((row, i) => (
                        <tr key={i}>
                          {preview.columns.map((c) => {
                            const v = row[c.name];
                            return (
                              <td key={c.name}>{v === null || v === undefined ? "—" : String(v)}</td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
                          <td>{c.missing}</td>
                          <td>{c.unique}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h2>{t(lang, "step3")}</h2>
            <div className="run-row">
              <button
                type="button"
                className="primary"
                onClick={run}
                disabled={analyzing || previewing}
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
            </div>
          )}
        </div>

        <div className="results-col">
          {result ? (
            <ResultView result={result} lang={lang} />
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
