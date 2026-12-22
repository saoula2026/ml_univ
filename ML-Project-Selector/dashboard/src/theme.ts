export type Theme = "light" | "dark";

export interface ThemeStorage {
  getItem?(key: string): string | null;
  setItem?(key: string, value: string): void;
}

const THEME_KEY = "mlselector-theme";

export function resolveInitialTheme(
  storedTheme: string | null,
  systemPrefersDark: boolean,
): Theme {
  if (storedTheme === "light" || storedTheme === "dark") return storedTheme;
  return systemPrefersDark ? "dark" : "light";
}

export function readInitialTheme(storage: ThemeStorage, systemPrefersDark: boolean): Theme {
  let saved: string | null = null;
  try {
    saved = storage.getItem?.(THEME_KEY) ?? null;
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
  return resolveInitialTheme(saved, systemPrefersDark);
}

export function persistTheme(storage: ThemeStorage, theme: Theme): void {
  try {
    storage.setItem?.(THEME_KEY, theme);
  } catch {
    // The in-memory theme still works if persistence is denied.
  }
}

export function is3dEligible(input: {
  reducedMotion: boolean;
  width: number;
}): boolean {
  return !input.reducedMotion && input.width >= 768;
}

export function hasWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}
