import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppErrorBoundary } from "./AppErrorBoundary";
import { setLanguage } from "../i18n";

function CrashingChild(): never { throw new Error("malformed EDA payload"); }
const reload = vi.fn();
beforeEach(() => { vi.stubGlobal("location", { reload }); reload.mockClear(); setLanguage("en"); });

describe("AppErrorBoundary", () => {
  it("keeps the shell visible and reports a recoverable UI error", () => {
    render(<AppErrorBoundary><CrashingChild /></AppErrorBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent("Dashboard could not render this response");
    expect(screen.getByRole("alert")).toHaveTextContent("The result could not be displayed safely.");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
  it("localizes error recovery in Arabic and can retry without reloading", () => {
    setLanguage("ar");
    render(<AppErrorBoundary><CrashingChild /></AppErrorBoundary>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("تعذّر عرض استجابة لوحة التحليل");
    expect(screen.getByRole("alert")).toHaveAttribute("dir", "rtl");
    fireEvent.click(screen.getByRole("button", { name: "حاول مجددًا" }));
    expect(reload).not.toHaveBeenCalled();
  });
});
