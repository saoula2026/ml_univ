import { describe, expect, it } from "vitest";
import { localizeCiMethod, localizeIssue, localizeOperationReason, localizeReason, localizeStatus } from "./i18n";

describe("dynamic message localization", () => {
  it.each([
    "no_target_in_unsupervised", "target_high_missingness", "target_looks_like_identifier",
    "invalid_bin_count", "too_many_classes", "target_coerced_to_numeric", "target_discretized",
  ])("translates the emitted backend code %s rather than falling through", code => {
    expect(localizeIssue("ar", code, "SERVER FALLBACK")).toMatch(/[\u0600-\u06ff]/);
  });

  it.each([
    "12 categories: possible classification target",
    "6 distinct values: could be classification or regression",
    "90 integer values: possible regression target",
    "high missingness",
    "I could not identify a sufficiently plausible prediction target. Therefore, I recommend clustering as a possible unsupervised learning task. The closest candidate was weak.",
  ])("translates recommendation reason %s", reason => {
    expect(localizeReason("ar", reason)).toMatch(/[\u0600-\u06ff]/);
    expect(localizeReason("en", reason)).toBe(reason);
  });

  it("keeps unknown diagnostics and English text verbatim", () => {
    expect(localizeIssue("ar", "future_code", "diagnostic <detail>")).toBe("diagnostic <detail>");
    expect(localizeReason("ar", "future evidence")).toBe("future evidence");
    expect(localizeOperationReason("ar", "future operation")).toBe("future operation");
    expect(localizeIssue("en", "target_not_found", "Target revenue not found")).toBe("Target revenue not found");
  });

  it("translates known result status and interval method values", () => {
    expect(localizeStatus("ar", "ok")).toMatch(/[\u0600-\u06ff]/);
    expect(localizeCiMethod("ar", "percentile bootstrap over locked-holdout predictions")).toMatch(/[\u0600-\u06ff]/);
    expect(localizeCiMethod("ar", "future method")).toBe("future method");
  });

  it.each(["all values missing", "datetime feature; not encoded by the current tabular pipeline", "row cap 2000", "feature cap 80; highest variance/cardinality kept"])("translates preprocessing reason %s", reason => {
    expect(localizeOperationReason("ar", reason)).toMatch(/[\u0600-\u06ff]/);
    expect(localizeOperationReason("en", reason)).toBe(reason);
  });
});
