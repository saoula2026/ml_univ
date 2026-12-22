import type { Language } from "../api";
import { t } from "../i18n";

export function PreviewTable({ lang, columns, head, tail, omittedRows, omittedColumns }: {
  lang: Language; columns: string[]; head: Record<string, unknown>[]; tail: Record<string, unknown>[];
  omittedRows: number; omittedColumns: string[];
}) {
  function table(rows: Record<string, unknown>[], label: string) {
    return <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className="data-table"><caption>{label}</caption>
        <thead><tr>{columns.map(name => <th scope="col" key={name}>{name}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>{columns.map(name => <td key={name}>{row[name] == null ? "—" : String(row[name])}</td>)}</tr>)}</tbody>
      </table>
    </div>;
  }
  return <>
    {table(head, t(lang, "previewHead"))}
    {omittedRows > 0 && <p className="preview-divider">{omittedRows} {t(lang, "previewOmitted")}</p>}
    {tail.length > 0 && table(tail, t(lang, "previewTail"))}
    {omittedColumns.length > 0 && <p className="muted small">+{omittedColumns.length} {t(lang, "previewTruncated")}: {omittedColumns.join(", ")}</p>}
  </>;
}
