# Visual presentation outline

Each slide has one dominant visual. Body copy is limited to labels; spoken explanation belongs in the speaker notes embedded in the deck.

| # | Takeaway title | Dominant visual | Click-controlled motion | What it explains |
|---:|---|---|---|---|
| 1 | لماذا نحتاج مساراً؟ | Decision maze, with stacked HTML nodes on mobile | Clicks emphasize ambiguity, then the need for evidence; all labels are visible initially | The problem is not “pick a favorite algorithm”; it is making assumptions and comparisons visible. |
| 2 | من يتأثر؟ | SVG stakeholder tree rooted at “CSV user” | Branches open one at a time | A student/researcher using a tabular CSV must understand task inference, model comparison, and evidence boundaries. |
| 3 | الفكرة: افصل الأدوار | SVG split diagram: rules → CV → holdout | Three nodes appear sequentially and connect | Suggestions, selection, and confirmation are different roles. |
| 4 | كيف تتحرك البيانات؟ | Animated SVG pipeline | Each click moves a data packet through inspect → review → train/CV → winner → holdout | The actual system order, including protected evaluation. |
| 5 | ثلاث مهام، ثلاثة أدلة | Tree of classification/regression/clustering | Clicking highlights a task; all metric labels remain visible | The task determines the evidence: macro F1, RMSE, or internal silhouette. |
| 6 | لماذا لا نلمس الاختبار؟ | Code-built fold matrix plus local image placeholder for sealed evidence analogy | Folds light up; then only the winner crosses the holdout gate | Selection happens on training CV; holdout confirms once. |
| 7 | ماذا أظهر المثال؟ | Horizontal bars from the repository’s TP2 training-RMSE column | Selecting a row highlights it; source label stays visible | Training fit is not cross-validation or selector validation; no losing-model holdout values are shown. |
| 8 | ما الذي نعرفه؟ | Two-column balance: implemented vs unconfirmed | Panels are emphasized in sequence, without hiding their text | Honest boundary: useful governed workflow, no proven Stage-B generalization. |
