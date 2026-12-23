import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AssociationTerrain } from "./AssociationTerrain";
import type { MatrixPayload } from "../api";

const matrix: MatrixPayload = { labels: ["length", "width"], values: [[1, 0.25], [0.25, 1]] };
vi.mock("./AssociationTerrain3D", () => ({ default: (props: { onValue: (value: string) => void }) => <button onClick={() => props.onValue("length × width: 0.250")}>3D canvas fixture</button> }));

describe("AssociationTerrain", () => {
  beforeEach(() => { vi.stubGlobal("innerWidth", 1200); vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })); });

  it("shows 2D by default and loads the 3D view only after a user request", async () => {
    render(<AssociationTerrain lang="en" matrix={matrix} />);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as WebGLRenderingContext);
    expect(screen.getByRole("button", { name: "3D terrain" })).toBeInTheDocument();
    expect(screen.queryByText("3D canvas fixture")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "3D terrain" }));
    expect(await screen.findByText("3D canvas fixture")).toBeInTheDocument();
  });

  it.each([
    ["narrow viewport", 500, false], ["reduced motion", 1200, true],
  ])("keeps 2D as fallback for %s", async (_name, width, reducedMotion) => {
    vi.stubGlobal("innerWidth", width);
    vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<AssociationTerrain lang="en" matrix={matrix} />);
    fireEvent.click(screen.getByRole("button", { name: "3D terrain" }));
    await waitFor(() => expect(screen.getByText(/unavailable here/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "2D matrix" })).toBeInTheDocument();
  });

  it("exposes exact matrix values in a non-canvas accessible table", () => {
    render(<AssociationTerrain lang="en" matrix={matrix} />);
    expect(screen.getByRole("table", { name: "Mutual-information terrain" })).toHaveTextContent("0.250");
  });
});
