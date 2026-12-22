import type { Language } from "../api";
import { t } from "../i18n";

export type WorkflowStage = "dataset" | "configure" | "explore" | "results";

const stages: Array<{ id: WorkflowStage; label: "workflowDataset" | "workflowConfigure" | "workflowExplore" | "workflowResults"; href: string }> = [
  { id: "dataset", label: "workflowDataset", href: "#dataset" },
  { id: "configure", label: "workflowConfigure", href: "#configure" },
  { id: "explore", label: "workflowExplore", href: "#explore" },
  { id: "results", label: "workflowResults", href: "#results" },
];

export function WorkflowRail({ lang, current, completed }: {
  lang: Language;
  current: WorkflowStage;
  completed: WorkflowStage[];
}) {
  return (
    <nav className="workflow-rail" aria-label={t(lang, "workflow")}>
      {stages.map((stage, index) => {
        const isCurrent = current === stage.id;
        const isComplete = completed.includes(stage.id);
        return (
          <a
            key={stage.id}
            href={stage.href}
            className={`workflow-step ${isCurrent ? "current" : ""} ${isComplete ? "complete" : ""}`}
            aria-current={isCurrent ? "step" : undefined}
          >
            <span className="workflow-index" aria-hidden="true">{isComplete ? "✓" : String(index + 1).padStart(2, "0")}</span>
            <span className="workflow-label">{t(lang, stage.label)}</span>
            <span className="workflow-track" aria-hidden="true" />
          </a>
        );
      })}
    </nav>
  );
}
