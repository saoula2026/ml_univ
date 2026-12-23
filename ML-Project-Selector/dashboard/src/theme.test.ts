import { describe, expect, it } from "vitest";
import { is3dEligible, persistTheme, resolveInitialTheme } from "./theme";

describe("theme preferences", () => {
  it("uses the system preference when there is no saved override", () => {
    expect(resolveInitialTheme(null, true)).toBe("dark");
    expect(resolveInitialTheme(null, false)).toBe("light");
  });

  it("uses a saved valid theme over the system preference", () => {
    expect(resolveInitialTheme("light", true)).toBe("light");
    expect(resolveInitialTheme("dark", false)).toBe("dark");
  });

  it("persists the chosen theme", () => {
    const values = new Map<string, string>();
    persistTheme({ setItem: (key, value) => values.set(key, value) }, "dark");
    expect(values.get("mlselector-theme")).toBe("dark");
  });
});

describe("3D eligibility", () => {
  it("allows the optional view only when motion is allowed and viewport is wide", () => {
    expect(is3dEligible({ reducedMotion: false, width: 1024 })).toBe(true);
    expect(is3dEligible({ reducedMotion: true, width: 1024 })).toBe(false);
    expect(is3dEligible({ reducedMotion: false, width: 767 })).toBe(false);
  });

  it("allows the accessible SVG 3D-style view without WebGL", () => {
    expect(is3dEligible({ reducedMotion: false, width: 1024 })).toBe(true);
  });
});
