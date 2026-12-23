import type { Language, Recommendation } from "../api";
import { localizeReason, t, type MessageKey } from "../i18n";

const confidenceKeys: Record<string, MessageKey> = { high: "confidenceHigh", medium: "confidenceMedium", low: "confidenceLow" };
function confidence(lang: Language, label: string) { return confidenceKeys[label] ? t(lang, confidenceKeys[label]) : label; }

export function RecommendationPanel({ lang, recommendation: rec, loading, accepted, disabled = false, onAccept, onManual }: {
  lang: Language; recommendation: Recommendation | null; loading: boolean; accepted: boolean; disabled?: boolean; onAccept: () => void; onManual: () => void;
}) {
  return <section className="card recommendation-card" aria-live="polite">
    <div className="section-head"><h2>{t(lang, "recommendTitle")}</h2>{rec && <span className={`badge ${accepted ? "strong" : "soft"}`}>{t(lang, accepted ? "recommendAccepted" : "manualOverride")}</span>}</div>
    <p className="muted small">{t(lang, "recommendAdvisory")}</p>
    {loading && !rec && <p className="note">{t(lang, "recommendWaiting")}</p>}
    {rec && <>
      <div className="recommend-grid">
        <div className="metric-card"><span>{t(lang, "taskLabel")}</span><b>{t(lang, rec.task === "clustering" ? "unsupervised" : rec.task)}</b></div>
        <div className="metric-card"><span>{t(lang, "recommendTarget")}</span><b>{rec.target ?? t(lang, "recommendNoTarget")}</b></div>
        <div className="metric-card"><span>{t(lang, "recommendConfidence")}</span><b>{confidence(lang, rec.confidence_label)}</b></div>
      </div>
       <p className="small">{rec.reason.split("; ").map(reason => localizeReason(lang, reason)).join("؛ ")}</p>
       {rec.candidates.length > 0 && <details><summary>{t(lang, "recommendReasons")}</summary><ul className="candidate-list">{rec.candidates.slice(0, 3).map(c => <li key={c.column}><div className="candidate-head"><b>{c.column}</b><span className="muted small">{t(lang, c.task === "clustering" ? "unsupervised" : c.task as "classification" | "regression")} · {confidence(lang, c.confidence_label)}</span></div><span className="muted small">{c.reasons.slice(0, 2).map(reason => localizeReason(lang, reason)).join(" · ")}</span></li>)}</ul></details>}
      <div className="run-row"><button type="button" className="primary" disabled={disabled} onClick={onAccept}>{t(lang, "recommendAccept")}</button><button type="button" className="ghost" disabled={disabled} onClick={onManual}>{t(lang, "recommendKeepManual")}</button></div>
    </>}
  </section>;
}
