import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props { children: ReactNode; }
interface State { error: Error | null; }

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("Dashboard UI error", error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return <main className="fatal-error" role="alert">
      <h1>Dashboard could not render this response</h1>
      <p>{this.state.error.message}</p>
      <button type="button" className="primary" onClick={() => window.location.reload()}>Reload dashboard</button>
    </main>;
  }
}
