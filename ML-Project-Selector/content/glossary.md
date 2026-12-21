# Presentation glossary

| English term | Arabic term used | Meaning in this project |
|---|---|---|
| Dataset | مجموعة البيانات | The uploaded or bundled tabular data being profiled and evaluated. |
| Task | المهمة | Classification, regression, or clustering. |
| Target | المتغير الهدف | The column predicted for supervised tasks; clustering has no target. |
| Profile | خصائص البيانات | Evidence about shape, missingness, duplicates, feature scale, and task-specific statistics. |
| Rules-based shortlist | قائمة مرشحين بقواعد شفافة | Up to three suggestions produced by explicit rules with reasons; not a trained selector. |
| Cross-validation (CV) | التحقق المتقاطع (CV) | Five training folds used to compare/tune supervised candidates. |
| Holdout | مجموعة اختبار محمية | The reserved 20% used once to confirm the selected supervised winner. |
| Fold-local preprocessing | معالجة داخل الطية | Imputation, encoding, and scaling fitted using training rows, then reused for validation rows. |
| Winner | الفائز | The candidate ranked first by training evidence and then evaluated on holdout. |
| Macro F1 | Macro F1 | Primary classification metric in the current protocol. |
| RMSE | RMSE | Primary regression metric in the current protocol; lower is better. |
| Silhouette | Silhouette | Internal clustering evidence; it does not prove real-world groups. |
| Noise | الضجيج | DBSCAN points labelled as noise, not counted as a cluster. |
| Stage B | المرحلة B | Future dataset-level research; not a trained selector in this release. |
