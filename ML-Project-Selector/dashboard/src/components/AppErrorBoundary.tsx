import { Component, type ErrorInfo, type ReactNode } from "react";
import { currentLanguage, t } from "../i18n";

interface Props { children: ReactNode; }
interface State { error: Error | null; }

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("Dashboard UI error", error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    const lang = currentLanguage();
    return <main className="fatal-error" role="alert" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <h1>{t(lang, "errorBoundaryTitle")}</h1>
      <p>{t(lang, "errorBoundaryFallback")}</p>
      <button type="button" className="primary" onClick={() => this.setState({ error: null })}>{t(lang, "errorBoundaryRetry")}</button>
    </main>;
  }
}
