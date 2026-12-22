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
});
