import type { Language, ValidationResult } from "../api";
import { localizeIssue, t } from "../i18n";

export function ValidationPanel({ lang, validation, checking }: { lang: Language; validation: ValidationResult | null; checking: boolean }) {
  return <>
    {checking && <p className="note" role="status">{t(lang, "validateChecking")}</p>}
    {validation && !validation.ok && <div className="alert" role="alert"><strong>{t(lang, "validateBlocked")}</strong><ul className="issue-list">{validation.errors.map((e, i) => <li key={`${e.code}-${i}`}>{localizeIssue(lang, e.code, e.message)}</li>)}</ul></div>}
    {validation && validation.warnings.length > 0 && <div className="warn-box"><strong>{t(lang, "validateWarnings")}</strong><ul className="issue-list">{validation.warnings.map((w, i) => <li key={`${w.code}-${i}`}>{localizeIssue(lang, w.code, w.message)}</li>)}</ul></div>}
  </>;
}
