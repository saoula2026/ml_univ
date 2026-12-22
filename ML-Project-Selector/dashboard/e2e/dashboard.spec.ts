import { expect, test } from "@playwright/test";
import { resolve } from "node:path";

const fixtures = resolve(process.cwd(), "../tests/fixtures/demo");

test("responsive shell keeps the run action reachable and 2D by default", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 900, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Analysis workflow" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Run analysis/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("Arabic selection sets RTL while preserving the scientific axis direction", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "عربي" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("navigation", { name: "مسار التحليل" })).toBeVisible();
});

test("CSV upload leaves execution to the user", async ({ page }) => {
  await page.route("**/api/preview", route => route.fulfill({ json: {
    file: { name: "clean_numeric_classification.csv", bytes: 128, rows_in_file: 10, columns_in_file: 2 },
    columns: [
      { name: "feature", dtype: "float64", numeric: true, missing: 0, missing_rate: 0, unique: 10, unique_ratio: 1 },
      { name: "label", dtype: "int64", numeric: true, missing: 0, missing_rate: 0, unique: 2, unique_ratio: .2 },
    ],
    head: [{ feature: 1, label: 0 }],
    preview: { total_rows: 10, total_columns: 2, shown_columns: ["feature", "label"], omitted_columns: [], head: [{ feature: 1, label: 0 }], tail: [], omitted_rows: 0, head_rows: 1, tail_rows: 0, truncated_columns: false, parse: { encoding: "utf-8", delimiter: ",", duplicate_headers: 0, renamed_columns: [], missing_tokens: {}, mixed_type_columns: [], warnings: [] } },
  } }));
  await page.route("**/api/recommend", route => route.fulfill({ json: {
    task: "classification", target: "label", confidence: .8, confidence_label: "high", target_confidence: .8,
    rule: "fixture", reason: "Fixture advisory recommendation", candidates: [], advisory: true,
    characteristics: { n_rows: 10, n_cols: 2, numeric_columns: 2, categorical_columns: 0, missing_rate: 0, potential_identifiers: [] },
  } }));
  await page.route("**/api/validate", route => route.fulfill({ json: { ok: true, errors: [], warnings: [], target: null, options: {} } }));
  await page.route("**/api/analyze/supervised", route => route.fulfill({ json: {
    mode: "supervised", task: "classification", target: "label", explanation: "Measured fixture evaluation.",
    file: { name: "clean_numeric_classification.csv", bytes: 128, rows_in_file: 10, columns_in_file: 2 },
    profile: { n_rows: 10, n_cols: 2, columns: ["feature", "label"], missing_rate: 0, numeric_columns: 2, categorical_columns: 0 },
    winner: { model: "fixture_model", label: "Fixture model", status: "ok", params: {} },
    ranking: [{ model: "fixture_model", label: "Fixture model", status: "ok", primary: .8, f1_macro: { mean: .8, std: .02, per_fold: [.8] }, accuracy: { mean: .8, std: .02, per_fold: [.8] }, balanced_accuracy: { mean: .8, std: .02, per_fold: [.8] } }],
    metrics: { f1_macro: .8, accuracy: .8, balanced_accuracy: .8 }, plots: {}, protocol: { strategy: "fixture" }, recommendation: {},
    warnings: [], operations: [], model: { source: "rule", version: "fixture", evidence: null },
    confidence_intervals: { n_resamples: 100, confidence: .95, seed: 7, method: "bootstrap fixture interval", metrics: { f1_macro: { low: .75, high: .85, n: 10 } } },
    selection_rationale: { winner: "fixture_model", winner_label: "Fixture model", primary_metric: "f1_macro", primary_value: .8, runner_up: null, runner_up_value: null, gap: null, evaluation: "locked_holdout", why: "Fixture demonstration." },
  } }));
  await page.goto("/");
  await page.getByLabel("Choose or drop a CSV file").setInputFiles(resolve(fixtures, "clean_numeric_classification.csv"));
  await expect(page.getByText("clean_numeric_classification.csv")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept recommendation" })).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Accept recommendation" }).click();
  await expect(page.getByText("Recommendation accepted")).toBeVisible();
  const run = page.getByRole("button", { name: /Run analysis/ });
  await expect(run).toBeEnabled({ timeout: 10000 });
  await run.click();
  await expect(page.getByText("Measured fixture evaluation.")).toBeVisible();
  await expect(page.getByText("Fixture model", { exact: true }).first()).toBeVisible();
});
