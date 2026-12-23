import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UploadPanel } from "./UploadPanel";
import { PreviewTable } from "./PreviewTable";
import { RecommendationPanel } from "./RecommendationPanel";
import { ValidationPanel } from "./ValidationPanel";
import type { Recommendation } from "../api";

export const recommendation: Recommendation = {
  task: "classification", target: "label", confidence: 0.8, confidence_label: "high",
  target_confidence: 0.8, rule: "test", reason: "Fixture recommendation", candidates: [], advisory: true,
  characteristics: { n_rows: 50, n_cols: 3, numeric_columns: 2, categorical_columns: 1, missing_rate: 0, potential_identifiers: [] },
};

describe("workflow panels", () => {
  it("offers CSV selection, reports progress and uses the same handler for drops", () => {
    const onFile = vi.fn();
    render(<UploadPanel lang="en" file={null} onFile={onFile} previewing progress={0.5} inputKey={0} preview={null} />);
    const input = screen.getByLabelText("Choose or drop a CSV file");
    expect(input).toHaveAttribute("accept", ".csv,text/csv");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    const csv = new File(["a,b\n1,2"], "data.csv");
    fireEvent.drop(screen.getByTestId("dropzone"), { dataTransfer: { files: [csv] } });
    expect(onFile).toHaveBeenCalledWith(csv);
  });

  it("keeps head and tail values and discloses omitted rows and columns", () => {
    render(<PreviewTable lang="en" columns={["value"]} head={[{ value: "first" }]} tail={[{ value: "last" }]} omittedRows={80} omittedColumns={["hidden"]} />);
    expect(screen.getByText("first")).toBeInTheDocument();
    expect(screen.getByText("last")).toBeInTheDocument();
    expect(screen.getByText(/80/)).toBeInTheDocument();
    expect(screen.getByText(/hidden/)).toBeInTheDocument();
    expect(screen.getAllByRole("table")).toHaveLength(2);
  });

  it("keeps recommendations advisory until a user explicitly accepts", () => {
    const accept = vi.fn();
    const { rerender } = render(<RecommendationPanel lang="en" recommendation={recommendation} loading={false} accepted={false} onAccept={accept} onManual={vi.fn()} />);
    expect(screen.getByText(/not a calibrated probability/i)).toBeInTheDocument();
    expect(accept).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Accept/ }));
    expect(accept).toHaveBeenCalledOnce();
    rerender(<RecommendationPanel lang="en" recommendation={recommendation} loading={false} accepted onAccept={accept} onManual={vi.fn()} />);
    expect(screen.getByText("Recommendation accepted")).toBeInTheDocument();
  });

  it("renders blocking errors separately from nonblocking warnings", () => {
    render(<ValidationPanel lang="en" checking={false} validation={{ ok: false, errors: [{ code: "bad", message: "Invalid target" }], warnings: [{ code: "warn", message: "Small sample" }], target: null, options: {} }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid target");
    expect(screen.getByText("Small sample")).toBeInTheDocument();
  });

  it("formats fractional missing rates as percentages in the column profile", () => {
    const preview = {
      file: { name: "rates.csv", bytes: 8, rows_in_file: 100, columns_in_file: 3 },
      columns: [
        { name: "none", dtype: "float64", numeric: true, missing: 0, missing_rate: 0, unique: 2, unique_ratio: .02 },
        { name: "some", dtype: "float64", numeric: true, missing: 5, missing_rate: .05, unique: 2, unique_ratio: .02 },
        { name: "all", dtype: "float64", numeric: true, missing: 100, missing_rate: 1, unique: 0, unique_ratio: 0 },
      ],
      head: [],
      preview: { total_rows: 100, total_columns: 3, shown_columns: ["none", "some", "all"], omitted_columns: [], head: [], tail: [], omitted_rows: 100, head_rows: 0, tail_rows: 0, truncated_columns: false, parse: { encoding: "utf-8", delimiter: ",", duplicate_headers: 0, renamed_columns: [], missing_tokens: {}, mixed_type_columns: [], warnings: [] } },
    };
    render(<UploadPanel lang="en" file={new File([""], "rates.csv")} onFile={vi.fn()} previewing={false} progress={null} inputKey={0} preview={preview} />);
    fireEvent.click(screen.getByText("Column profile"));
    expect(screen.getByText("0 (0.0%)")).toBeInTheDocument();
    expect(screen.getByText("5 (5.0%)")).toBeInTheDocument();
    expect(screen.getByText("100 (100.0%)")).toBeInTheDocument();
  });
});
