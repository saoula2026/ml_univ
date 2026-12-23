// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("three", () => ({
  WebGLRenderer: class { constructor() { throw new Error("no webgl in jsdom"); } },
  Scene: class {}, PerspectiveCamera: class {}, Group: class {},
  BufferGeometry: class {}, BufferAttribute: class {}, PointsMaterial: class {},
  Points: class {}, LineBasicMaterial: class {}, Line: class {}, Vector3: class {},
}));
afterEach(cleanup);

describe("academic slide deck shell", () => {
  it("navigates sequentially with next/previous and arrow keys", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Intelligent ML Algorithm Selector" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(screen.getByRole("heading", { name: /One question, two stages/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: /dataset-level decision/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByRole("heading", { name: /One question, two stages/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(screen.getByRole("heading", { name: "Intelligent ML Algorithm Selector" })).toBeTruthy();
  });

  it("shows the measured results with regret values and decision badges", () => {
    render(<App />);
    const tabs = screen.getByRole("tablist", { name: "Slides" });
    fireEvent.click(within(tabs).getAllByRole("tab")[6]); // results slide
    expect(screen.getByText(/4\.79297/)).toBeTruthy();
    expect(screen.getByText(/learned selector used/)).toBeTruthy();
    expect(screen.getByText(/baseline rule kept/)).toBeTruthy();
  });

  it("switches language without losing the active slide", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Language" })).getByRole("button", { name: "ع" }));
    expect(document.documentElement.dir).toBe("rtl");
    expect(screen.getByRole("heading", { name: "اختيار الخوارزمية قرار على مستوى مجموعة البيانات" })).toBeTruthy();
  });

  it("exposes a fullscreen control that does not throw without the API", () => {
    render(<App />);
    const fs = screen.getByRole("button", { name: "Fullscreen" });
    expect(fs).toBeTruthy();
    expect(() => fireEvent.click(fs)).not.toThrow();
  });
});
