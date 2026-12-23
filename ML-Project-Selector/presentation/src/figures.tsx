import { lodoEvidence, uploadFixtures, type Lang } from "./evidence";

const T = (lang: Lang) => (en: string, ar: string) => (lang === "ar" ? ar : en);

/* ---------- shared bits ---------- */

export function PipelineStrip({ lang }: { lang: Lang }) {
  const t = T(lang);
  const steps: Array<[string, string, string]> = [
    [t("Stage A", "المرحلة أ"), t("Governed benchmark", "تجريب محكوم"), "profile → CV → locked holdout"],
    [t("Reports", "التقارير"), t("Real records", "سجلات حقيقية"), "reproducible artifacts"],
    [t("Stage B", "المرحلة ب"), t("Meta-learning selector", "مُنتقي بالتعلّم الآلي"), "LODO-validated"],
    [t("Product", "المنتج"), t("Bilingual dashboard", "لوحة ثنائية اللغة"), "FastAPI upload flow"],
  ];
  return (
    <div className="fig-strip" dir="ltr">
      {steps.map(([k, head, sub], i) => (
        <span className="fig-strip-item" key={head}>
          <span className="fig-strip-box">
            <small>{k}</small><strong>{head}</strong><span>{sub}</span>
          </span>
          {i < steps.length - 1 && <b className="fig-arrow">→</b>}
        </span>
      ))}
    </div>
  );
}

export function Roadmap({ lang }: { lang: Lang }) {
  const t = T(lang);
  const steps: Array<[string, string]> = [
    [t("Question", "السؤال"), t("Why dataset-level?", "لماذا على مستوى المجموعة؟")],
    [t("Protocol", "البروتوكول"), t("Leakage-safe by design", "آمن من التسريب بالتصميم")],
    [t("Corpus + LODO", "المجموعة وLODO"), t("72 datasets, grouped", "72 مجموعة، مُجمّعة")],
    [t("Results", "النتائج"), t("Regret decides the rule", "الندم يقرر القاعدة")],
    [t("Limits + product", "الحدود والمنتج"), t("What we can(not) claim", "ما يمكن/لا يمكن ادعاؤه")],
  ];
  return (
    <div className="fig-roadmap">
      {steps.map(([head, sub], i) => (
        <div className="fig-road-step" key={head} style={{ animationDelay: `${i * 110}ms` }}>
          <span className="fig-road-num">{i + 1}</span>
          <strong>{head}</strong><small>{sub}</small>
        </div>
      ))}
    </div>
  );
}

export function AnatomyDiagram({ lang }: { lang: Lang }) {
  const t = T(lang);
  const flow = (a: string, b: string, c: string) => (
    <div className="fig-flow" dir="ltr"><span>{a}</span><b>→</b><span>{b}</span><b>→</b><span>{c}</span></div>
  );
  return (
    <div className="compare-grid">
      <div className="panel fig-anatomy">
        <h3>{t("Ordinary ML — one dataset", "تعلّم عادي — مجموعة واحدة")}</h3>
        <div className="fig-table-rows" aria-hidden="true">
          {[0, 1, 2, 3].map((r) => <i key={r} />)}
          <span>… {t("rows = examples", "الصفوف = أمثلة")}</span>
        </div>
        {flow(t("Dataset", "المجموعة"), t("Train", "التدريب"), t("Predict row", "التنبؤ بالصف"))}
        <p className="fig-cap">{t("Output: a model for new rows.", "الناتج: نموذج لصفوف جديدة.")}</p>
      </div>
      <div className="panel accent fig-anatomy">
        <h3>{t("Meta-learning — many datasets", "تعلّم وصفي — مجموعات عديدة")}</h3>
        <div className="fig-table-rows multi" aria-hidden="true">
          {[0, 1, 2].map((c) => <span className="mini-sheet" key={c}><i /><i /><i /></span>)}
          <span>× 72</span>
        </div>
        {flow(t("Meta-features", "الخصائص الوصفية"), t("Selector", "المُنتقي"), t("Algorithm choice", "اختيار الخوارزمية"))}
        <p className="fig-cap">{t("Output: which algorithm to try first.", "الناتج: الخوارزمية التي تُجرَّب أولًا.")}</p>
      </div>
    </div>
  );
}

/* ---------- protocol figures ---------- */

export function SplitBar({ lang }: { lang: Lang }) {
  const t = T(lang);
  return (
    <div className="fig-split" dir="ltr">
      <div className="fig-seg train"><strong>{t("Train", "التدريب")}</strong><span>{t("preprocessing fit inside folds · K-fold CV", "المعالجة داخل الطيّات · تحقق متقاطع")}</span></div>
      <div className="fig-seg holdout"><strong>{t("Locked holdout", "اختبار محجوز")}</strong><span>{t("once", "مرة واحدة")}</span></div>
      <span className="fig-seg-note">{t("selection by mean CV — never by the holdout, never best-fold", "الاختيار بمتوسط CV — لا بالاختبار المحجوز ولا بأفضل طيّة")}</span>
    </div>
  );
}

export function LodoGrid({ lang }: { lang: Lang }) {
  const t = T(lang);
  return (
    <div className="fig-lodo">
      <div className="fig-dots" role="img" aria-label={t("72 dataset dots; one highlighted as held out", "72 نقطة؛ واحدة مميزة كمجموعة محجوزة")}>
        {Array.from({ length: 72 }, (_, i) => (
          <i key={i} className={i === 17 ? "held" : i < 50 ? "cls" : "reg"} />
        ))}
      </div>
      <div className="fig-legend-row">
        <span><i className="dot cls" />{t("train datasets (71 per fold)", "مجموعات التدريب (71 في كل طيّة)")}</span>
        <span><i className="dot held" />{t("held-out dataset (1)", "المجموعة المحجوزة (1)")}</span>
        <span><i className="dot reg" />{t("regression pool (22)", "مجموعة الانحدار (22)")}</span>
      </div>
      <p className="fig-cap">{t("Rows of one dataset never cross the train/test boundary. 72 folds.", "صفوف المجموعة الواحدة لا تعبر حد التدريب/الاختبار أبدًا. 72 طيّة.")}</p>
    </div>
  );
}

/* ---------- corpus ---------- */

export function CorpusDonut({ lang }: { lang: Lang }) {
  const t = T(lang);
  const r = 52; const c = 2 * Math.PI * r; const clsLen = (50 / 72) * c;
  return (
    <div className="fig-donut-wrap">
      <svg viewBox="0 0 140 140" className="fig-donut" role="img" aria-label={t("50 classification, 22 regression of 72 datasets", "50 تصنيف و22 انحدار من 72")}>
        <circle cx="70" cy="70" r={r} className="donut-track" />
        <circle cx="70" cy="70" r={r} className="donut-cls" strokeDasharray={`${clsLen} ${c - clsLen}`} transform="rotate(-90 70 70)" />
        <circle cx="70" cy="70" r={r} className="donut-reg" strokeDasharray={`${c - clsLen} ${clsLen}`} strokeDashoffset={-clsLen} transform="rotate(-90 70 70)" />
        <text x="70" y="68" textAnchor="middle" className="donut-big">72</text>
        <text x="70" y="88" textAnchor="middle" className="donut-sub">{t("datasets", "مجموعة")}</text>
      </svg>
      <div className="fig-donut-legend">
        <span><i className="dot cyan" /><b>50</b> {t("classification · OpenML-CC18 (99)", "تصنيف · OpenML-CC18 (99)")}</span>
        <span><i className="dot blue" /><b>22</b> {t("regression · OpenML-CTR23 (353)", "انحدار · OpenML-CTR23 (353)")}</span>
        <span><i className="dot amber" /><b>35</b> {t("exclusions recorded", "استبعادات موثّقة")}</span>
        <span><i className="dot good" /><b>0</b> {t("collection failures", "فشل في التجميع")}</span>
      </div>
    </div>
  );
}

/* ---------- results ---------- */

const ciNums = (s?: string): [number, number] | null => {
  if (!s) return null;
  const m = s.match(/[\d.]+/g);
  return m && m.length >= 2 ? [Number(m[0]), Number(m[1])] : null;
};

export function TopBars({ lang }: { lang: Lang }) {
  const t = T(lang);
  const group = (name: string, top1: number, top3: number, d1: string, d3: string) => (
    <div className="fig-topgroup">
      <h4>{name}</h4>
      <div className="fig-bar-row"><span>{t("top-1", "الأول")}</span><div className="fig-track"><i className="b1" style={{ width: `${top1 * 100}%` }} /></div><b>{d1}</b></div>
      <div className="fig-bar-row"><span>{t("top-3", "أفضل 3")}</span><div className="fig-track"><i className="b3" style={{ width: `${top3 * 100}%` }} /></div><b>{d3}</b></div>
    </div>
  );
  const c = lodoEvidence.classification; const r = lodoEvidence.regression;
  return (
    <div className="fig-topbars">
      {group(t("Classification (n=50)", "التصنيف (50)"), c[0].value, c[1].value, c[0].display, c[1].display)}
      {group(t("Regression (n=22)", "الانحدار (22)"), r[0].value, r[1].value, r[0].display, r[1].display)}
      <p className="fig-cap">{t("Share of held-out datasets whose best algorithm is in the learned top-k.", "حصة المجموعات المحجوزة التي يكون أفضل خوارزمية فيها ضمن أفضل k متعلم.")}</p>
    </div>
  );
}

export function RegretForest({ lang }: { lang: Lang }) {
  const t = T(lang);
  const panel = (name: string, learnedIdx: number, data: typeof lodoEvidence.classification, verdict: string, good: boolean) => {
    const learned = data[learnedIdx]; const global = data[learnedIdx + 1];
    const lc = ciNums(learned.ci); const gc = ciNums(global.ci);
    const max = Math.max(lc?.[1] ?? 0, gc?.[1] ?? 0, learned.value, global.value) * 1.12;
    const row = (label: string, v: number, d: string, ci: [number, number] | null, cls: string) => (
      <div className="fig-forest-row">
        <span className="fig-forest-label">{label}</span>
        <div className="fig-forest-track">
          {ci && <i className={`whisker ${cls}`} style={{ left: `${(ci[0] / max) * 100}%`, width: `${((ci[1] - ci[0]) / max) * 100}%` }} />}
          <b className={`fig-forest-dot ${cls}`} style={{ left: `${(v / max) * 100}%` }} />
        </div>
        <span className="fig-forest-val">{d}{ci ? ` [${ci[0]}, ${ci[1]}]` : ""}</span>
      </div>
    );
    return (
      <div className={`panel fig-forest ${good ? "good" : "warn"}`}>
        <h3>{name} <span className={`tag ${good ? "good" : ""}`}>{verdict}</span></h3>
        {row(t("Learned", "المتعلّم"), learned.value, learned.display, lc, "learned")}
        {row(t("Global-best", "الأفضل العام"), global.value, global.display, gc, "global")}
        <p className="fig-cap">{t("Mean normalized regret ↓ better · whiskers = 95% bootstrap CI", "متوسط الندم المُعيار ↓ أفضل · الشريط = فاصل ثقة 95%")}</p>
      </div>
    );
  };
  return (
    <div className="compare-grid tight fig-forests">
      {panel(t("Classification", "التصنيف"), 2, lodoEvidence.classification, t("baseline rule kept", "قاعدة الأساس تُحفظ"), false)}
      {panel(t("Regression", "الانحدار"), 2, lodoEvidence.regression, t("learned selector used", "المُنتقي المتعلّم يُستخدم"), true)}
    </div>
  );
}

/* ---------- inference ---------- */

export function InferenceBars({ lang }: { lang: Lang }) {
  const t = T(lang);
  const rows: Array<[string, number, string, string]> = [
    [t("Task detection (true target)", "كشف المهمة (هدف حقيقي)"), 1.0, "1.000", "72/72"],
    [t("Target inferred (no target given)", "استنتاج الهدف (دون هدف)"), 70 / 72, "97.2%", "70/72"],
    [t("Task + target both correct", "المهمة والهدف معًا"), 66 / 72, "91.7%", "66/72"],
  ];
  return (
    <div className="fig-inference">
      {rows.map(([label, v, d, frac]) => (
        <div className="fig-bar-row big" key={label}>
          <span>{label}</span>
          <div className="fig-track"><i className="b1" style={{ width: `${v * 100}%` }} /></div>
          <b>{d} <small>({frac})</small></b>
        </div>
      ))}
      <div className="fig-fail-notes">
        <span>✕ {t("6 task errors: discrete numeric regression targets read as classification", "6 أخطاء مهمة: أهداف انحدار رقمية متقطعة قُرئت كتصنيف")}</span>
        <span>✕ <span dir="ltr">forest_fires → Y</span> · <span dir="ltr">naval_propulsion_plant → lever_position</span></span>
      </div>
    </div>
  );
}

/* ---------- upload fixtures ---------- */

export function FixtureMatrix({ lang }: { lang: Lang }) {
  const t = T(lang);
  // compact key metric only (first segment of the verified metrics string)
  const key = (m: string) => m.split("·")[0].trim();
  return (
    <div className="fig-fixtures">
      <div className="fig-fixture-grid">
        {uploadFixtures.map((f) => (
          <div className={`fig-fixture ${f.warning ? "warned" : ""}`} key={f.file}>
            <span className="fig-fixture-task">{f.task[lang]}</span>
            <code dir="ltr">{f.file.replace(".csv", "")}</code>
            <strong>{f.winner}</strong>
            <small dir="ltr">{key(f.metrics[lang])}</small>
            {f.warning && <em>⚠ {f.warning[lang]}</em>}
            {f.operations && !f.warning && <em className="ops">{f.operations[lang]}</em>}
          </div>
        ))}
      </div>
      <p className="fig-cap">{t("Nine bundled demo fixtures — bounded workflow evidence, not a generalization claim. Warnings stay attached to their rows.", "تسعة ملفات تجريبية — دليل مسار محدود، وليس ادعاء تعميم. التحذيرات ملازمة لصفوفها.")}</p>
    </div>
  );
}

/* ---------- course study gauges ---------- */

export function GaugeBars({ lang }: { lang: Lang }) {
  const t = T(lang);
  const rows: Array<[string, number, string]> = [
    ["F1-macro (CV)", 0.9764, "0.9764 ± 0.0106"],
    [t("Accuracy (test)", "الدقة (الاختبار)"), 0.9825, "0.9825"],
    ["F1-macro (test)", 0.9812, "0.9812"],
    ["ROC-AUC (test)", 0.9954, "0.9954"],
  ];
  return (
    <div className="fig-gauges">
      {rows.map(([label, v, d]) => (
        <div className="fig-bar-row big" key={label}>
          <span>{label}</span>
          <div className="fig-track"><i className="b3" style={{ width: `${v * 100}%` }} /></div>
          <b>{d}</b>
        </div>
      ))}
      <p className="fig-cap">{t("Logistic Regression — best of 7 algorithms, stratified 5-fold CV · 569 rows · 30 features · seed 42", "الانحدار اللوجستي — الأفضل من 7 خوارزميات، تحقق طبقي خماسي · 569 صفًا · 30 خاصية · بذرة 42")}</p>
    </div>
  );
}
