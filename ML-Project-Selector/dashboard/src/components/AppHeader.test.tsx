import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppHeader } from "./AppHeader";

describe("AppHeader", () => {
  it("exposes labelled theme and language controls with service health", () => {
    render(
      <AppHeader
        lang="en"
        onLanguage={vi.fn()}
        theme="dark"
        onTheme={vi.fn()}
        health="ok"
        healthInfo={{ status: "ok", meta_model_loaded: true, model_version: "1", n_training_datasets: 12 }}
      />,
    );
    expect(screen.getByRole("group", { name: "Theme" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Language" })).toBeTruthy();
    expect(screen.getByText("API connected")).toBeTruthy();
    expect(screen.getByText("Meta-model loaded")).toBeTruthy();
  });
});
