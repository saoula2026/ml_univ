import { describe, expect, it } from "vitest";
import { lodoEvidence, uploadFixtures } from "./evidence";
import { buildSlides } from "./slides";

describe("verified presentation evidence", () => {
  it("contains the validated meta-dataset scope", () => {
    expect(lodoEvidence.classification[2].display).toBe("0.05625");
    expect(lodoEvidence.regression[2].display).toBe("0.26041");
  });

  it("contains all nine final upload fixtures", () => {
    expect(uploadFixtures).toHaveLength(9);
    expect(uploadFixtures.find((f) => f.file === "duplicate_records.csv")?.warning?.en).toContain("Not generalization evidence");
    expect(uploadFixtures.find((f) => f.file === "unlabeled_clustering.csv")?.protocol.en).toContain("Same-data");
  });

  it("preserves both learned and global-best regret for each task", () => {
    expect(lodoEvidence.classification.find((m) => m.label.en === "Global-best regret")?.display).toBe("0.03097");
    expect(lodoEvidence.regression.find((m) => m.label.en === "Global-best regret")?.display).toBe("4.79297");
  });

  it("builds a sequential bilingual slide deck with a results slide", () => {
    const en = buildSlides("en");
    const ar = buildSlides("ar");
    expect(en.length).toBeGreaterThanOrEqual(10);
    expect(ar).toHaveLength(en.length);
    expect(en.map((s) => s.id)).toEqual(
      expect.arrayContaining(["title", "roadmap", "question", "pipeline", "protocol", "corpus", "results", "inference", "product", "course", "conclusion"]),
    );
    expect(en[0].id).toBe("title");
    expect(en[en.length - 1].id).toBe("conclusion");
  });
});
