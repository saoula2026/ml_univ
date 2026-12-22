import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppErrorBoundary } from "./AppErrorBoundary";

function CrashingChild(): never { throw new Error("malformed EDA payload"); }

describe("AppErrorBoundary", () => {
  it("keeps the shell visible and reports a recoverable UI error", () => {
    render(<AppErrorBoundary><CrashingChild /></AppErrorBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent("malformed EDA payload");
    expect(screen.getByRole("button", { name: "Reload dashboard" })).toBeInTheDocument();
  });
});
