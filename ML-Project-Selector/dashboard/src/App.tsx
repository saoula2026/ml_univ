import { useEffect, useRef, useState } from "react";
import {
  analyzeSupervised, analyzeUnsupervised, computeEda, getHealth, previewFile, recommendFile, validateConfig,
  type AnalysisResult, type EdaResult, type HealthResult, type Language, type Mode,
  type PreviewResult, type Recommendation, type SupervisedTask, type ValidationResult,
} from "./api";
import { EdaView } from "./EdaView";
import { setLanguage, t } from "./i18n";
import { ResultView } from "./ResultView";
import { AppHeader } from "./components/AppHeader";
import { WorkflowRail } from "./components/WorkflowRail";
import { UploadPanel } from "./components/UploadPanel";
import { RecommendationPanel } from "./components/RecommendationPanel";
import { ValidationPanel } from "./components/ValidationPanel";
import { persistTheme, readInitialTheme, type Theme } from "./theme";

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [theme, setTheme] = useState<Theme>(() => {
    try { return readInitialTheme(window.localStorage, window.matchMedia("(prefers-color-scheme: dark)").matches); }
    catch { return "light"; }
  });
  const manualTheme = useRef(false);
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
  const [validationError, setValidationError] = useState(false);
  const [validationRetry, setValidationRetry] = useState(0);
  const [recommendError, setRecommendError] = useState(false);
  const [edaError, setEdaError] = useState(false);
  const [edaRetry, setEdaRetry] = useState(0);
  const [eda, setEda] = useState<EdaResult | null>(null);
  const [edaLoading, setEdaLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileToken = useRef(0);
  const configToken = useRef(0);
  const validatedToken = useRef<number | null>(null);
  const runToken = useRef(0);

  useEffect(() => {
    setLanguage(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    try { manualTheme.current = ["light", "dark"].includes(localStorage.getItem("mlselector-theme") ?? ""); } catch { /* Optional persistence. */ }
    const change = () => { if (!manualTheme.current) setTheme(media.matches ? "dark" : "light"); };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  function chooseTheme(next: Theme) {
    manualTheme.current = true;
    setTheme(next);
    try { persistTheme(window.localStorage, next); } catch { /* In-memory choice remains available. */ }
  }

  useEffect(() => {
    let cancelled = false;
    getHealth().then(h => { if (!cancelled) { setHealthInfo(h); setHealth(h.status === "ok" ? "ok" : "offline"); } })
      .catch(() => { if (!cancelled) setHealth("offline"); });
    return () => { cancelled = true; };
  }, []);

  async function handleFile(f: File | null) {
    const token = ++fileToken.current;
    ++configToken.current; ++runToken.current; validatedToken.current = null;
    setAnalyzing(false); setValidationError(false); setRecommendError(false); setEdaError(false);
    setError(null); setResult(null); setPreview(null); setRecommendation(null); setRecommendAccepted(false);
    setValidation(null); setEda(null); setMode(null); setTask("classification"); setTarget("");
    setDiscretize(false); setNBins(4); setUploadProgress(null); setFile(f);
    setPreviewing(false); setRecommendLoading(false); setValidating(false); setEdaLoading(false);
    if (!f) return;
    setPreviewing(true);
    try {
      const p = await previewFile(f, fraction => { if (token === fileToken.current) setUploadProgress(fraction); });
      if (token !== fileToken.current) return;
      setPreview(p); setPreviewing(false);
      void loadRecommendation(f, token);
    } catch (e) {
      if (token !== fileToken.current) return;
      setError(e instanceof Error ? e.message : String(e)); setFile(null); setPreviewing(false);
    } finally { if (token === fileToken.current) setUploadProgress(null); }
  }

  async function loadRecommendation(f: File, token: number) {
    setRecommendLoading(true); setRecommendError(false);
    try { const rec = await recommendFile(f); if (token === fileToken.current) setRecommendation(rec); }
    catch { if (token === fileToken.current) { setRecommendation(null); setRecommendError(true); } }
    finally { if (token === fileToken.current) setRecommendLoading(false); }
  }

  // Bounded EDA excludes the explicitly selected target. Existing API contract is unchanged.
  useEffect(() => {
    if (!file || !preview) return;
    const token = fileToken.current;
    let cancelled = false;
    setEdaLoading(true); setEda(null); setEdaError(false);
    const handle = window.setTimeout(() => {
      computeEda(file, target || null).then(out => { if (!cancelled && token === fileToken.current) setEda(out); })
        .catch(() => { if (!cancelled && token === fileToken.current) { setEda(null); setEdaError(true); } })
        .finally(() => { if (!cancelled && token === fileToken.current) setEdaLoading(false); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(handle); };
  }, [file, preview, target, edaRetry]);

  useEffect(() => {
    if (!file || !preview || !mode || (mode === "supervised" && !target)) {
      setValidation(null); setValidating(false); return;
    }
    const token = fileToken.current;
    const configuration = configToken.current;
    let cancelled = false;
    setValidating(true); setValidation(null); setValidationError(false); validatedToken.current = null;
    const handle = window.setTimeout(() => {
      validateConfig(file, mode, mode === "supervised" ? task : null, mode === "supervised" ? target : null, mode === "supervised" ? discretize : false, nBins)
        .then(v => { if (!cancelled && token === fileToken.current && configuration === configToken.current) { setValidation(v); validatedToken.current = configuration; } })
        .catch(() => { if (!cancelled && token === fileToken.current && configuration === configToken.current) { setValidation(null); setValidationError(true); } })
        .finally(() => { if (!cancelled && token === fileToken.current) setValidating(false); });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(handle); };
  }, [file, preview, mode, task, target, discretize, nBins, validationRetry]);

  function invalidateConfiguration() { ++configToken.current; ++runToken.current; validatedToken.current = null; setValidation(null); setValidationError(false); setResult(null); }
  function markManual() { invalidateConfiguration(); setRecommendAccepted(false); }
  function acceptRecommendation() {
    if (!recommendation || analyzing) return;
    invalidateConfiguration();
    setResult(null); setError(null); setRecommendAccepted(true); setDiscretize(false);
    if (recommendation.task === "clustering") { setMode("unsupervised"); setTarget(""); return; }
    setMode("supervised"); setTask(recommendation.task === "regression" ? "regression" : "classification");
    setTarget(recommendation.target ?? "");
  }
  function reset() { void handleFile(null); setInputKey(k => k + 1); }
  const blocked = validation !== null && !validation.ok;
  const discretizeAvailable = Boolean(validation?.options?.discretize?.available);
  const allowedBins = validation?.options?.discretize?.allowed_bins ?? [3, 4, 5];
  const canRun = Boolean(file && preview && mode && (mode === "unsupervised" || target) && validation?.ok && validatedToken.current === configToken.current) && !analyzing && !previewing && !validating;

  async function run() {
    if (!canRun) return;
    setError(null);
    if (!file) { setError(t(lang, "chooseFileFirst")); return; }
    if (!mode) { setError(t(lang, "chooseModeFirst")); return; }
    if (mode === "supervised" && !target) { setError(t(lang, "chooseTargetFirst")); return; }
    if (blocked) { setError(validation?.errors.map(e => e.message).join(" ") || t(lang, "validateBlocked")); return; }
    const token = ++runToken.current;
    setAnalyzing(true); setResult(null);
    try {
      const r = mode === "supervised" ? await analyzeSupervised(file, task, target, lang, discretize, nBins) : await analyzeUnsupervised(file, lang);
      if (token === runToken.current) setResult(r);
    } catch (e) { if (token === runToken.current) setError(e instanceof Error ? e.message : String(e)); }
    finally { if (token === runToken.current) setAnalyzing(false); }
  }

  return <div className="app-shell">
    <a className="skip-link" href="#workspace">{t(lang, "skipWorkspace")}</a>
    <AppHeader lang={lang} onLanguage={setLang} theme={theme} onTheme={chooseTheme} health={health} healthInfo={healthInfo} />
    <WorkflowRail lang={lang} current={result ? "results" : eda && mode ? "explore" : preview ? "configure" : "dataset"} completed={[...(preview ? ["dataset" as const] : []), ...(mode && !blocked && (mode === "unsupervised" || target) ? ["configure" as const] : []), ...(result ? ["explore" as const] : [])]} />
    <main className="layout" id="workspace">
      <div className="config-col">
        <UploadPanel lang={lang} file={file} onFile={handleFile} previewing={previewing} progress={uploadProgress} inputKey={inputKey} preview={preview} />
        {preview && (recommendLoading || recommendation) && <RecommendationPanel lang={lang} recommendation={recommendation} loading={recommendLoading} accepted={recommendAccepted} disabled={analyzing} onAccept={acceptRecommendation} onManual={() => setRecommendAccepted(false)} />}
        {recommendError && <div className="alert" role="alert"><span>{t(lang, "recommendServiceError")}</span><button type="button" onClick={() => { if (file) void loadRecommendation(file, fileToken.current); }}>{t(lang, "retry")}</button></div>}
        <section className="card configuration-panel" id="configure">
          <div className="section-head"><h2>{t(lang, "workflowConfigure")}</h2><span className="badge">02</span></div>
          <p className="muted small">{t(lang, "chooseModeHint")}</p>
          <fieldset disabled={analyzing} className="configuration-fields"><legend className="visually-hidden">{t(lang, "chooseMode")}</legend>
            <div className="mode-grid">
              {(["supervised", "unsupervised"] as Mode[]).map(m => <button key={m} type="button" className={`mode-card ${mode === m ? "selected" : ""}`} aria-pressed={mode === m} onClick={() => { setMode(m); if (m === "unsupervised") { setTarget(""); setDiscretize(false); } markManual(); setError(null); }}><strong>{t(lang, m)}</strong><span>{t(lang, m === "supervised" ? "supervisedDesc" : "unsupervisedDesc")}</span></button>)}
            </div>
            {mode === "supervised" && <div className="form-grid">
              <div className="field"><span className="field-label">{t(lang, "task")}</span><div className="segmented" role="group" aria-label={t(lang, "task")}>{(["classification", "regression"] as SupervisedTask[]).map(tk => <button key={tk} type="button" className={task === tk ? "active" : ""} aria-pressed={task === tk} onClick={() => { setTask(tk); setDiscretize(false); markManual(); }}>{t(lang, tk)}</button>)}</div></div>
              <label className="field"><span className="field-label">{t(lang, "target")}</span><select value={target} onChange={e => { setTarget(e.target.value); setDiscretize(false); markManual(); }} disabled={!preview}><option value="">{t(lang, "targetPlaceholder")}</option>{preview?.columns.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select><small className="muted">{t(lang, "targetHint")}</small></label>
              {(discretizeAvailable || discretize) && <div className="discretize-box"><label className="checkbox-row"><input type="checkbox" checked={discretize} onChange={e => { setDiscretize(e.target.checked); markManual(); }} /><span>{t(lang, "discretizeEnable")}</span></label>{discretize && <label className="field"><span className="field-label">{t(lang, "discretizeBins")}</span><select value={nBins} onChange={e => { setNBins(Number(e.target.value)); markManual(); }}>{allowedBins.map(b => <option key={b} value={b}>{b}</option>)}</select><small className="muted">{t(lang, "discretizeHint")}</small></label>}</div>}
            </div>}
            {mode === "unsupervised" && <p className="note">{t(lang, "unsupervisedNoTarget")}</p>}
          </fieldset>
          <ValidationPanel lang={lang} validation={validation} checking={validating} />
          {validationError && <div className="alert" role="alert"><span>{t(lang, "validationServiceError")}</span><button type="button" onClick={() => setValidationRetry(v => v + 1)}>{t(lang, "retry")}</button></div>}
        </section>
        <section className="card run-panel">
          <div className="section-head"><h2>{t(lang, "step3")}</h2><span className="badge">{mode ? t(lang, mode) : "—"}</span></div>
          <p className="muted small">{t(lang, "runHint")}</p>
          <div className="run-row"><button type="button" className="primary" onClick={run} disabled={!canRun}>{analyzing ? t(lang, "running") : t(lang, "runAnalysis")} <span aria-hidden="true">↗</span></button><button type="button" className="ghost" onClick={reset} disabled={analyzing}>{t(lang, "reset")}</button></div>
        </section>
        {error && <div className="alert" role="alert"><strong>{t(lang, "errorTitle")}</strong><span>{error}</span></div>}
      </div>
      <div className="results-col">
        <div className="workspace-heading"><div><p className="eyebrow">{t(lang, "workspaceLabel")}</p><h2>{t(lang, result ? "workflowResults" : "edaTitle")}</h2></div><span className="badge soft">{t(lang, "sessionOnly")}</span></div>
        <div id="explore">
          {edaLoading && <p className="note" role="status">{t(lang, "edaLoading")}</p>}
          {edaError && <div className="alert" role="alert"><span>{t(lang, "edaServiceError")}</span><button type="button" onClick={() => setEdaRetry(v => v + 1)}>{t(lang, "retry")}</button></div>}
          {eda ? <EdaView key={`${fileToken.current}:${target}`} eda={eda} lang={lang} /> : <section className="card empty-results">
            <div className="observatory-grid" aria-hidden="true"><span /><span /><span /><span /><span /></div>
            <p className="eyebrow">{t(lang, "observatory")}</p><h2>{t(lang, "emptyTitle")}</h2><p className="muted">{t(lang, "noResults")}</p><p className="small muted">{t(lang, "emptyNote")}</p>
          </section>}
        </div>
        <div id="results" aria-busy={analyzing}>{analyzing && <p className="note" role="status">{t(lang, "running")}</p>}{result && <ResultView result={result} lang={lang} />}</div>
        <footer className="footer-note">{t(lang, "footerNote")}</footer>
      </div>
    </main>
  </div>;
}
