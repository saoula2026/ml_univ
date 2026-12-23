export type Lang = "en" | "ar";
export interface LocalizedText { en: string; ar: string }
export interface MetricDatum { label: LocalizedText; value: number; display: string; ci?: string }
export interface UploadFixture {
  file: string; task: LocalizedText; target: string; winner: string;
  metrics: LocalizedText; protocol: LocalizedText;
  warning?: LocalizedText; operations?: LocalizedText;
}
// Verified values only — sources: ML-Project-Selector/README.md and
// docs/dashboard-validation-2026-12-22.md. CI strings are 95% bootstrap
// percentile intervals over datasets (LODO).

export const lodoEvidence: Record<"classification" | "regression", MetricDatum[]> = {
  classification: [
    { label: { en: "Learned top-1", ar: "الأول المتعلّم" }, value: 0.300, display: "0.300", ci: "[0.180, 0.440]" },
    { label: { en: "Learned top-3", ar: "أفضل 3 متعلّم" }, value: 0.720, display: "0.720", ci: "[0.580, 0.840]" },
    { label: { en: "Learned regret", ar: "ندم المتعلّم" }, value: 0.05625, display: "0.05625", ci: "[0.03162, 0.08767]" },
    { label: { en: "Global-best regret", ar: "ندم الأفضل العام" }, value: 0.03097, display: "0.03097", ci: "[0.02064, 0.04246]" },
  ],
  regression: [
    { label: { en: "Learned top-1", ar: "الأول المتعلّم" }, value: 0.2273, display: "0.227", ci: "[0.045, 0.409]" },
    { label: { en: "Learned top-3", ar: "أفضل 3 متعلّم" }, value: 0.7727, display: "0.773", ci: "[0.591, 0.910]" },
    { label: { en: "Learned regret", ar: "ندم المتعلّم" }, value: 0.26041, display: "0.26041", ci: "[0.02105, 0.64389]" },
    { label: { en: "Global-best regret", ar: "ندم الأفضل العام" }, value: 4.79297, display: "4.79297", ci: "[0.19736, 13.33293]" },
  ],
};

export const uploadFixtures: UploadFixture[] = [
  { file: "clean_numeric_classification.csv", task: { en: "Classification", ar: "تصنيف" }, target: "label", winner: "Logistic regression", metrics: { en: "Accuracy 0.964286 · macro-F1 0.964240 · n=28", ar: "الدقة 0.964286 · F1 الكلي 0.964240 · العدد=28" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" } },
  { file: "regression.csv", task: { en: "Regression", ar: "انحدار" }, target: "target", winner: "Polynomial ridge", metrics: { en: "RMSE 0.455502 · MAE 0.382469 · R² 0.974851", ar: "RMSE 0.455502 · MAE 0.382469 · R² 0.974851" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" } },
  { file: "mixed_categorical_classification.csv", task: { en: "Classification", ar: "تصنيف" }, target: "churn", winner: "Logistic regression", metrics: { en: "Accuracy 0.966667 · macro-F1 0.966330 · n=30", ar: "الدقة 0.966667 · F1 الكلي 0.966330 · العدد=30" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" } },
  { file: "missing_values_regression.csv", task: { en: "Regression", ar: "انحدار" }, target: "price", winner: "Polynomial OLS", metrics: { en: "RMSE 2.054997 · MAE 1.791480 · R² 0.913826 · n=32", ar: "RMSE 2.054997 · MAE 1.791480 · R² 0.913826 · العدد=32" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" }, operations: { en: "1 missing target row dropped", ar: "حذف صف هدف مفقود واحد" } },
  { file: "arabic_columns_classification.csv", task: { en: "Classification", ar: "تصنيف" }, target: "النتيجة", winner: "MLP", metrics: { en: "Accuracy 0.961538 · macro-F1 0.961481 · n=26", ar: "الدقة 0.961538 · F1 الكلي 0.961481 · العدد=26" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" } },
  { file: "id_columns_classification.csv", task: { en: "Classification", ar: "تصنيف" }, target: "diagnosis", winner: "Logistic regression", metrics: { en: "Accuracy 1.000 · n=24", ar: "الدقة 1.000 · العدد=24" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" }, operations: { en: "2 identifier-like columns dropped", ar: "حذف عمودين شبيهين بالمعرف" } },
  { file: "duplicate_records.csv", task: { en: "Classification", ar: "تصنيف" }, target: "outcome", winner: "MLP", metrics: { en: "Accuracy 1.000 · n=22", ar: "الدقة 1.000 · العدد=22" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" }, warning: { en: "14 duplicate rows flagged; not removed. Not generalization evidence.", ar: "تم تعليم 14 صفًا مكررًا ولم تُحذف. ليست دليلًا على التعميم." } },
  { file: "binary_target_regression.csv", task: { en: "Regression", ar: "انحدار" }, target: "outcome", winner: "Ridge", metrics: { en: "RMSE 0.310688 · R² 0.611193 · n=24", ar: "RMSE 0.310688 · R² 0.611193 · العدد=24" }, protocol: { en: "Locked 20% holdout", ar: "اختبار محجوز 20%" }, warning: { en: "Binary target regression warning", ar: "تحذير هدف انحدار ثنائي" } },
  { file: "unlabeled_clustering.csv", task: { en: "Unsupervised", ar: "غير موجّه" }, target: "—", winner: "K-means · 3 clusters", metrics: { en: "Silhouette 0.559898 · sizes 59/60/61", ar: "Silhouette 0.559898 · الأحجام 59/60/61" }, protocol: { en: "Same-data internal indices", ar: "مؤشرات داخلية على البيانات نفسها" }, warning: { en: "Selection-biased internal validity", ar: "صلاحية داخلية متحيزة للاختيار" } },
];

export const limits: LocalizedText[] = [
  { en: "72 datasets produce bounded evidence, not a guarantee of future performance.", ar: "تنتج 72 مجموعة أدلة محدودة وليست ضمانًا للأداء المستقبلي." },
  { en: "Meta-features and labels use documented row/feature caps and 3-fold labeling.", ar: "تستخدم الخصائص والتسميات حدود الصفوف/الخصائص الموثقة وثلاث طيات للتسمية." },
  { en: "Automatic task and target inference is useful but not perfect: 66/72 both correct.", ar: "استنتاج المهمة والهدف مفيد لكنه غير كامل: 66/72 صحيحان معًا." },
  { en: "Upload quick-CV confirms a chosen run; it is separate from the locked benchmark archive.", ar: "التحقق السريع عند الرفع يؤكد التشغيل المختار، وهو منفصل عن أرشيف التجارب المحجوز." },
];

export const text = (value: LocalizedText, lang: "en" | "ar") => value[lang];
