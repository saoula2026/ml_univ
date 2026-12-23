import { useRef, useState } from "react";
import type { Language, PreviewResult } from "../api";
import { localizeIssue, t, type MessageKey } from "../i18n";
import { PreviewTable } from "./PreviewTable";

export function UploadPanel({ lang, file, onFile, previewing, progress, inputKey, preview }: {
  lang: Language; file: File | null; onFile: (file: File | null) => void;
  previewing: boolean; progress: number | null; inputKey: number; preview: PreviewResult | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const parse = preview?.preview.parse ?? preview?.file.parse;
  return <section className="card upload-panel" id="dataset" aria-busy={previewing}>
    <div className="section-head"><h2>{t(lang, "workflowDataset")}</h2><span className="badge">CSV</span></div>
    <p className="muted small">{t(lang, "uploadHint")}</p>
    <div className={`dropzone ${dragging ? "dragging" : ""}`} data-testid="dropzone"
      onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); onFile(e.dataTransfer.files[0] ?? null); }}>
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M16 21V5m-6 6 6-6 6 6M6 21v6h20v-6" /></svg>
      <button type="button" className="ghost" onClick={() => input.current?.click()}>{t(lang, "chooseFile")}</button>
      <input ref={input} key={inputKey} className="visually-hidden" aria-label={t(lang, "chooseFile")} type="file" accept=".csv,text/csv" onChange={e => onFile(e.target.files?.[0] ?? null)} />
      <span className="file-name">{file ? file.name : t(lang, "dropHint")}</span>
    </div>
    {progress !== null && <div className="progress-wrap"><progress aria-label={t(lang, "uploadProgress")} max={100} value={Math.round(progress * 100)} aria-valuenow={Math.round(progress * 100)} /><span className="muted small">{Math.round(progress * 100)}% · {t(lang, "uploadProgress")}</span></div>}
    {previewing && <p className="note" role="status">{progress !== null && progress >= 1 ? t(lang, "uploadParsing") : t(lang, "previewing")}</p>}
    {preview && <>
      <div className="dataset-stats">
        <div><span>{t(lang, "rowsLabel")}</span><b>{preview.file.rows_in_file.toLocaleString(lang)}</b></div>
        <div><span>{t(lang, "columnsLabel")}</span><b>{preview.file.columns_in_file}</b></div>
        <div><span>{t(lang, "sizeLabel")}</span><b>{preview.file.bytes < 1024 ? `${preview.file.bytes} B` : `${(preview.file.bytes / 1024).toFixed(1)} KB`}</b></div>
      </div>
      {parse && <details className="parse-box"><summary>{t(lang, "previewParse")} · {parse.encoding}</summary>
        <div className="parse-grid"><span>{t(lang, "previewEncoding")}: <b>{parse.encoding}</b></span><span>{t(lang, "previewDelimiter")}: <b>{parse.delimiter}</b></span></div>
        {Object.keys(parse.missing_tokens).length > 0 && <p className="small">{t(lang, "previewMissingTokens")}: {Object.entries(parse.missing_tokens).map(([col, tokens]) => `${col} (${Object.entries(tokens).map(([token, n]) => `${token}: ${n}`).join(", ")})`).join(" · ")}</p>}
        {parse.mixed_type_columns.length > 0 && <ul className="issue-list small">{parse.mixed_type_columns.map(m => <li key={m.column}>{m.column}: {(m.numeric_parse_rate * 100).toFixed(0)}% {t(lang, "numericLooking")}</li>)}</ul>}
         {parse.warnings.length > 0 ? <ul className="issue-list small">{parse.warnings.map((w, i) => <li key={`${w.code}-${i}`}>{localizeIssue(lang, w.code, w.message)}</li>)}</ul> : <p className="muted small">{t(lang, "previewNoWarnings")}</p>}
      </details>}
      <PreviewTable lang={lang} columns={preview.preview.shown_columns ?? preview.columns.map(c => c.name)} head={preview.preview.head ?? preview.head} tail={preview.preview.tail} omittedRows={preview.preview.omitted_rows} omittedColumns={preview.preview.omitted_columns} />
      <details className="profile-details"><summary>{t(lang, "columnProfile")}</summary>
         <div className="table-scroll" tabIndex={0} role="region" aria-label={t(lang, "columnProfile")}><table className="data-table"><thead><tr>{(["colName", "colType", "colMissing", "colUnique"] as MessageKey[]).map(key => <th key={key}>{t(lang, key)}</th>)}</tr></thead><tbody>{preview.columns.map(c => <tr key={c.name}><td>{c.name}</td><td>{c.dtype}</td><td>{c.missing} ({(c.missing_rate * 100).toFixed(1)}%)</td><td>{c.unique}</td></tr>)}</tbody></table></div>
      </details>
    </>}
  </section>;
}
