import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as api from "./api";

vi.mock("./api", async () => {
  const actual = await vi.importActual<typeof import("./api")>("./api");
  return {
    ...actual,
    getHealth: vi.fn(), previewFile: vi.fn(), recommendFile: vi.fn(), validateConfig: vi.fn(),
    computeEda: vi.fn(), analyzeSupervised: vi.fn(), analyzeUnsupervised: vi.fn(),
  };
});

describe("dashboard workflow shell", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.getHealth).mockResolvedValue({ status: "ok", meta_model_loaded: false, model_version: null, n_training_datasets: null });
    vi.mocked(api.recommendFile).mockResolvedValue({ task: "classification", target: "label", confidence: .8, confidence_label: "high", target_confidence: .8, rule: "test", reason: "Fixture recommendation", candidates: [], advisory: true, characteristics: { n_rows: 2, n_cols: 1, numeric_columns: 0, categorical_columns: 1, missing_rate: 0, potential_identifiers: [] } });
    vi.mocked(api.computeEda).mockResolvedValue({ n_rows: 1, n_cols: 1, sampled_rows: 1, target_excluded: null, columns_used: [], columns_omitted: [], pearson: null, mutual_information: null, high_correlation_pairs: [], missing: [], constant_columns: [], duplicate_rows: 0, duplicate_columns: [], potential_identifiers: [], categorical_columns: [], numeric_distributions: [], warnings: [], interpretation: {} });
  });

  it("toggles theme, tracks language and explicitly accepts advisory recommendations", async () => {
    vi.mocked(api.previewFile).mockResolvedValue({
      file: { name: "demo.csv", bytes: 8, rows_in_file: 2, columns_in_file: 2 },
      columns: [{ name: "label", dtype: "object", numeric: false, missing: 0, missing_rate: 0, unique: 2, unique_ratio: 1 }],
      head: [{ label: "a" }], preview: { total_rows: 2, total_columns: 1, shown_columns: ["label"], omitted_columns: [], head: [{ label: "a" }], tail: [], omitted_rows: 0, head_rows: 2, tail_rows: 0, truncated_columns: false, parse: { encoding: "utf-8", delimiter: ",", duplicate_headers: 0, renamed_columns: [], missing_tokens: {}, mixed_type_columns: [], warnings: [] } },
    });
    vi.mocked(api.recommendFile).mockResolvedValue({ task: "classification", target: "label", confidence: .8, confidence_label: "high", target_confidence: .8, rule: "test", reason: "Fixture recommendation", candidates: [], advisory: true, characteristics: { n_rows: 2, n_cols: 1, numeric_columns: 0, categorical_columns: 1, missing_rate: 0, potential_identifiers: [] } });
    vi.mocked(api.validateConfig).mockResolvedValue({ ok: true, errors: [], warnings: [], target: null, options: {} });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    await waitFor(() => expect(document.documentElement).toHaveAttribute("data-theme", "dark"));
    fireEvent.click(screen.getByRole("button", { name: "عربي" }));
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    fireEvent.change(screen.getByLabelText("Choose or drop a CSV file"), { target: { files: [new File(["label\na"], "demo.csv", { type: "text/csv" })] } });
    await screen.findByText("Fixture recommendation");
    expect(api.analyzeSupervised).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Accept recommendation" }));
    expect(screen.getByText("Recommendation accepted")).toBeInTheDocument();
  });

  it("provides keyboard-navigable workflow anchors", () => {
    render(<App />);
    expect(screen.getByRole("navigation", { name: "Analysis workflow" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Dataset/ })).toHaveAttribute("href", "#dataset");
    expect(screen.getByRole("link", { name: /Results/ })).toHaveAttribute("href", "#results");
  });

  it("shows validation service failures and keeps analysis disabled", async () => {
    vi.mocked(api.previewFile).mockResolvedValue({
      file: { name: "demo.csv", bytes: 8, rows_in_file: 2, columns_in_file: 2 },
      columns: [{ name: "label", dtype: "object", numeric: false, missing: 0, missing_rate: 0, unique: 2, unique_ratio: 1 }],
      head: [{ label: "a" }], preview: { total_rows: 2, total_columns: 1, shown_columns: ["label"], omitted_columns: [], head: [{ label: "a" }], tail: [], omitted_rows: 0, head_rows: 2, tail_rows: 0, truncated_columns: false, parse: { encoding: "utf-8", delimiter: ",", duplicate_headers: 0, renamed_columns: [], missing_tokens: {}, mixed_type_columns: [], warnings: [] } },
    });
    vi.mocked(api.validateConfig).mockRejectedValue(new Error("Validation service unavailable"));
    render(<App />);
    fireEvent.change(screen.getByLabelText("Choose or drop a CSV file"), { target: { files: [new File(["label\na"], "demo.csv", { type: "text/csv" })] } });
    fireEvent.click(await screen.findByRole("button", { name: /^Unsupervised/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Validation service unavailable");
    expect(screen.getByRole("button", { name: /Run analysis/ })).toBeDisabled();
    vi.mocked(api.validateConfig).mockResolvedValue({ ok: true, errors: [], warnings: [], target: null, options: {} });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Run analysis/ })).toBeEnabled());
  });

  it("ignores analysis results after the uploaded file changes", async () => {
    let resolveAnalysis!: (value: api.AnalysisResult) => void;
    vi.mocked(api.previewFile).mockImplementation(async file => ({
      file: { name: file.name, bytes: 8, rows_in_file: 2, columns_in_file: 2 },
      columns: [{ name: "label", dtype: "object", numeric: false, missing: 0, missing_rate: 0, unique: 2, unique_ratio: 1 }],
      head: [{ label: "a" }], preview: { total_rows: 2, total_columns: 1, shown_columns: ["label"], omitted_columns: [], head: [{ label: "a" }], tail: [], omitted_rows: 0, head_rows: 2, tail_rows: 0, truncated_columns: false, parse: { encoding: "utf-8", delimiter: ",", duplicate_headers: 0, renamed_columns: [], missing_tokens: {}, mixed_type_columns: [], warnings: [] } },
    }));
    vi.mocked(api.validateConfig).mockResolvedValue({ ok: true, errors: [], warnings: [], target: null, options: {} });
    vi.mocked(api.analyzeUnsupervised).mockImplementation(() => new Promise(resolve => { resolveAnalysis = resolve; }));
    render(<App />);
    const input = screen.getByLabelText("Choose or drop a CSV file");
    fireEvent.change(input, { target: { files: [new File(["x\n1"], "old.csv", { type: "text/csv" })] } });
    fireEvent.click(await screen.findByRole("button", { name: /^Unsupervised/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Run analysis/ })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: /Run analysis/ }));
    await waitFor(() => expect(api.analyzeUnsupervised).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Accept recommendation" })).toBeDisabled();
    fireEvent.change(input, { target: { files: [new File(["x\n2"], "new.csv", { type: "text/csv" })] } });
    await act(async () => resolveAnalysis({ mode: "unsupervised", task: "clustering", target: null, explanation: "STALE RESULT", file: { name: "old.csv", bytes: 8, rows_in_file: 2, columns_in_file: 1 }, profile: { n_rows: 2, n_cols: 1, columns: [], missing_rate: 0, numeric_columns: 1, categorical_columns: 0 }, winner: { model: "kmeans" }, ranking: [], metrics: {}, plots: {}, protocol: {}, recommendation: {}, model: { source: "rule" } }));
    await screen.findByText("new.csv");
    await waitFor(() => expect(screen.queryByText("STALE RESULT")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Run analysis/ })).toBeDisabled();
  });

  it("switches a completed narrative and rationale without running analysis again", async () => {
    vi.mocked(api.previewFile).mockResolvedValue({ file: { name: "demo.csv", bytes: 8, rows_in_file: 120, columns_in_file: 1 }, columns: [], head: [], preview: { total_rows: 120, total_columns: 0, shown_columns: [], omitted_columns: [], head: [], tail: [], omitted_rows: 120, head_rows: 0, tail_rows: 0, truncated_columns: false, parse: { encoding: "utf-8", delimiter: ",", duplicate_headers: 0, renamed_columns: [], missing_tokens: {}, mixed_type_columns: [], warnings: [] } } });
    vi.mocked(api.validateConfig).mockResolvedValue({ ok: true, errors: [], warnings: [], target: null, options: {} });
    vi.mocked(api.analyzeUnsupervised).mockResolvedValue({ mode: "unsupervised", task: "clustering", target: null, explanation: "Measured English result", explanation_by_language: { en: "Measured English result", ar: "نتيجة عربية مقاسة" }, profile: { n_rows: 120, n_cols: 1, columns: [], missing_rate: 0, numeric_columns: 1, categorical_columns: 0 }, winner: { model: "kmeans" }, ranking: [], metrics: {}, plots: {}, protocol: {}, recommendation: {}, model: { source: "rule" } });
    render(<App />);
    fireEvent.change(screen.getByLabelText("Choose or drop a CSV file"), { target: { files: [new File(["x\n1"], "demo.csv")] } });
    fireEvent.click(await screen.findByRole("button", { name: /^Unsupervised/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Run analysis/ })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: /Run analysis/ }));
    await screen.findByText("Measured English result");
    fireEvent.click(screen.getByRole("button", { name: "عربي" }));
    expect(screen.getByText("نتيجة عربية مقاسة")).toBeInTheDocument();
    expect(screen.queryByText("Measured English result")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByText("Measured English result")).toBeInTheDocument();
    expect(api.analyzeUnsupervised).toHaveBeenCalledOnce();
  });

  it("shows independent recommendation and EDA errors with retries in both languages", async () => {
    vi.mocked(api.previewFile).mockResolvedValue({ file: { name: "demo.csv", bytes: 8, rows_in_file: 2, columns_in_file: 1 }, columns: [], head: [], preview: { total_rows: 2, total_columns: 0, shown_columns: [], omitted_columns: [], head: [], tail: [], omitted_rows: 2, head_rows: 0, tail_rows: 0, truncated_columns: false, parse: { encoding: "utf-8", delimiter: ",", duplicate_headers: 0, renamed_columns: [], missing_tokens: {}, mixed_type_columns: [], warnings: [] } } });
    vi.mocked(api.recommendFile).mockRejectedValue(new Error("private server detail"));
    vi.mocked(api.computeEda).mockRejectedValue(new Error("private server detail"));
    render(<App />);
    fireEvent.change(screen.getByLabelText("Choose or drop a CSV file"), { target: { files: [new File(["x\n1"], "demo.csv")] } });
    expect(await screen.findByText("Recommendation service unavailable. You can still configure manually.")).toBeInTheDocument();
    expect(await screen.findByText("Exploratory analysis unavailable.")).toBeInTheDocument();
    expect(screen.queryByText("private server detail")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "عربي" }));
    expect(screen.getByText("خدمة التوصية غير متاحة. يمكنك ضبط الإعدادات يدويًا.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "إعادة المحاولة" })).toHaveLength(2);
  });
});
