import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    vi.mocked(api.getHealth).mockResolvedValue({ status: "ok", meta_model_loaded: false, model_version: null, n_training_datasets: null });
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
});
