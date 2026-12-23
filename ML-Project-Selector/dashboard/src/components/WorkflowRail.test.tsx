import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkflowRail } from "./WorkflowRail";

describe("WorkflowRail", () => {
  it("marks the current workflow stage and exposes section links", () => {
    render(<WorkflowRail lang="en" current="explore" completed={["dataset", "configure"]} />);
    expect(screen.getByRole("navigation", { name: "Analysis workflow" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Explore/ }).getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("link", { name: /Results/ }).getAttribute("aria-current")).toBeNull();
  });
});
