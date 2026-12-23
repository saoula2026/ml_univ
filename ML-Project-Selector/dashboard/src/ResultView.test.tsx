import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AnalysisResult } from "./api";
import { ResultView } from "./ResultView";

describe("localized result evidence", () => {
  it("translates isolation scope and nested preprocessing reasons without altering identifiers", () => {
    const result: AnalysisResult = {
      mode: "supervised", task: "regression", target: "revenue", explanation: "Measured result",
      profile: { n_rows: 120, n_cols: 2, columns: [], missing_rate: 0, numeric_columns: 2, categorical_columns: 0 },
      winner: { model: "ridge" }, ranking: [], metrics: {}, plots: {}, recommendation: {}, model: { source: "rule" },
      protocol: { feature_selection_scope: "training_only", shortlist_scope: "all_cv_rows_selection_biased", discretization_truth: "fold_local", strategy: "k-fold", note: "Candidates were ranked by cross-validation on the training portion; the winner was refit on that portion and scored once on a held-out 20%.", optional: null },
      operations: [{ action: "drop_columns", count: 1, reason: "unusable or identifier-like features", columns: [{ column: "customer_id", reason: "high-confidence identifier candidate" }] }],
    };
    render(<ResultView lang="ar" result={result} />);
    expect(screen.queryByText("training_only")).not.toBeInTheDocument();
    expect(screen.queryByText("all_cv_rows_selection_biased")).not.toBeInTheDocument();
    expect(screen.queryByText("fold_local")).not.toBeInTheDocument();
    expect(screen.queryByText(/high-confidence identifier candidate/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Candidates were ranked/)).not.toBeInTheDocument();
    expect(screen.queryByText("null")).not.toBeInTheDocument();
    expect(screen.getByText(/customer_id/)).toBeInTheDocument();
  });
});
