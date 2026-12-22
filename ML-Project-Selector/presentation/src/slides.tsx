import type { ReactNode } from "react";

export type Lang = "en" | "ar";

export interface SlideDef {
  id: string;
  kicker: string;
  title: string;
  content: ReactNode;
}

function Reveal({
  delay = 0,
  className = "",
  children,
}: {
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`reveal ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function StatCard({
  value,
  label,
  sub,
  delay = 0,
}: {
  value: string;
  label: string;
  sub?: string;
  delay?: number;
}) {
  return (
    <Reveal delay={delay} className="stat-card">
      <b>{value}</b>
      <span>{label}</span>
      {sub && <small>{sub}</small>}
    </Reveal>
  );
}

export function buildSlides(lang: Lang): SlideDef[] {
  const T = (en: string, ar: string) => (lang === "ar" ? ar : en);

  return [
    {
      id: "title",
      kicker: T("Academic presentation · Machine Learning", "عرض أكاديمي · تعلّم الآلة"),
      title: T("Intelligent ML Algorithm Selector", "مُنتقي خوارزميات التعلّم الآلي الذكي"),
      content: (
        <div className="title-body">
          <Reveal delay={120}>
            <p className="hero-sub">
              {T(
                "A governed, leakage-safe benchmark workflow plus an additive meta-learning selector validated by leave-one-dataset-out evaluation.",
                "مسار تجريب محكوم وآمن من تسريب البيانات، مع طبقة إضافية لاختيار الخوارزميات بالتعلّم الآلي، مُقيَّمة بترك حالة بيانات واحدة خارجًا.",
              )}
            </p>
          </Reveal>
          <Reveal delay={260}>
            <div className="chip-row">
              <span className="chip">{T("Stage A · Governed benchmark", "المرحلة أ · تجريب محكوم")}</span>
              <span className="chip accent">{T("Stage B · Meta-learning selector", "المرحلة ب · مُنتقي بالتعلّم")}</span>
              <span className="chip">{T("Bilingual dashboard", "لوحة ثنائية اللغة")}</span>
            </div>
          </Reveal>
          <Reveal delay={400}>
            <div className="author-card">
              <div>
                <strong>SAOULA YOUCEF ABDERRAZAK</strong>
                <span>{T("Artificial Intelligence · Master 1", "الذكاء الاصطناعي · ماستر 1")}</span>
              </div>
              <div>
                <strong>Ahmed Ben Yahia Elwancharissi University</strong>
                <span>Tissemsilt</span>
              </div>
            </div>
          </Reveal>
        </div>
      ),
    },
    {
      id: "question",
      kicker: T("01 · Research question", "٠١ · السؤال البحثي"),
      title: T(
        "Choosing an algorithm is a dataset-level decision",
        "اختيار الخوارزمية قرار على مستوى مجموعة البيانات",
      ),
      content: (
        <div>
          <div className="compare-grid">
            <Reveal delay={80} className="panel">
              <h3>{T("Ordinary machine learning", "تعلّم الآلة العادي")}</h3>
              <p>
                {T(
                  "One dataset. Rows are training examples. The output is a model that predicts a target for new rows.",
                  "مجموعة بيانات واحدة. الصفوف أمثلة تدريب. الناتج نموذج يتنبأ بالهدف لصفوف جديدة.",
                )}
              </p>
              <div className="flow-mini" dir="ltr">
                <span>Dataset</span><b>→</b><span>Train</span><b>→</b><span>Predict</span>
              </div>
            </Reveal>
            <Reveal delay={220} className="panel accent">
              <h3>{T("Meta-learning for algorithm selection", "تعلّم الآلة لاختيار الخوارزمية")}</h3>
              <p>
                {T(
                  "Many datasets. One example = one dataset + task. The output is a recommendation of which algorithm to try.",
                  "عدة مجموعات بيانات. المثال = مجموعة بيانات + مهمة. الناتج توصية بالخوارزمية التي ينبغي تجربتها.",
                )}
              </p>
              <div className="flow-mini" dir="ltr">
                <span>Meta-datasets</span><b>→</b><span>Features</span><b>→</b><span>Algorithm choice</span>
              </div>
            </Reveal>
          </div>
          <Reveal delay={360}>
            <p className="takeaway">
              {T(
                "Rows from the same dataset never become separate meta-examples; validation groups by dataset identity.",
                "صفوف المجموعة نفسها لا تتحول إلى أمثلة وصفية منفصلة؛ التحقق يتم بتجميع هوية مجموعة البيانات.",
              )}
            </p>
          </Reveal>
        </div>
      ),
    },
    {
      id: "pipeline",
      kicker: T("02 · Stage A", "٠٢ · المرحلة أ"),
      title: T(
        "A governed, leakage-safe benchmark",
        "تجريب محكوم وآمن من تسريب البيانات",
      ),
      content: (
        <div>
          <div className="flow-steps">
            {[
              [T("Dataset profile", "ملف البيانات"), T("Missingness, duplicates, balance, scale", "المفقودات، التكرار، التوازن، المقياس")],
              [T("Pipelines", "خطوط المعالجة"), T("Impute / scale / encode inside Pipeline", "التعويض والمقياس والترميز داخل Pipeline")],
              [T("Cross-validation", "التحقق المتقاطع"), T("Stratified or K-fold on training only", "طبقي أو K-fold على التدريب فقط")],
              [T("Locked holdout", "اختبار محجوز"), T("Evaluated once after all choices", "يُقيَّم مرة واحدة بعد تثبيت الاختيارات")],
              [T("Honest ranking", "ترتيب صادق"), T("Mean CV, task metric, ties flagged", "متوسط CV، مقياس المهمة، تمييز التعادل")],
              [T("Reports", "التقارير"), T("Real records and reproducible artifacts", "سجلات حقيقية ومخرجات قابلة للتكرار")],
            ].map(([head, sub], i) => (
              <Reveal key={head} delay={70 + i * 80} className="flow-step">
                <span className="step-num">{i + 1}</span>
                <strong>{head}</strong>
                <small>{sub}</small>
              </Reveal>
            ))}
          </div>
          <Reveal delay={620}>
            <ul className="bullet-grid">
              <li>{T("Preprocessing is fitted on training folds only.", "تُقدَّر المعالجة على طيّات التدريب فقط.")}</li>
              <li>{T("Model selection uses the mean CV score, never the best fold.", "اختيار النموذج يعتمد على متوسط CV لا على أفضل طيّة.")}</li>
              <li>{T("No composite score: F1-macro, RMSE or silhouette by task.", "لا درجة مركّبة: F1-macro أو RMSE أو Silhouette حسب المهمة.")}</li>
            </ul>
          </Reveal>
        </div>
      ),
    },
    {
      id: "protocol",
      kicker: T("03 · Stage B", "٠٣ · المرحلة ب"),
      title: T("Meta-example protocol and grouped validation", "بروتوكول المثال الوصفي والتحقق المُجمَّع"),
      content: (
        <div>
          <div className="protocol-grid">
            <Reveal delay={80} className="panel">
              <h3>{T("Anatomy of one meta-example", "بنية المثال الوصفي الواحد")}</h3>
              <pre className="code-card" dir="ltr">{`dataset_id, task
  ├─ meta-features  (from the raw table)
  │    cardinality · entropy · skewness
  │    correlations · landmarker CV scores
  └─ label = best algorithm
       3-fold CV on capped table`}</pre>
            </Reveal>
            <Reveal delay={200} className="panel">
              <h3>{T("Validation protocol", "بروتوكول التحقق")}</h3>
              <ul className="tick-list">
                <li>{T("Leave-one-dataset-out (LODO)", "ترك حالة بيانات واحدة خارجًا (LODO)")}</li>
                <li>{T("Never split rows of one dataset across train/test", "لا يُقسَّم صفوف المجموعة نفسها بين التدريب والاختبار")}</li>
                <li>{T("Baselines: global-best, simple rule, random", "خطوط أساس: الأفضل العام، القاعدة البسيطة، العشوائي")}</li>
                <li>{T("95% percentile bootstrap over datasets", "فاصل ثقة 95% بنسبة bootstrap على مجموعات البيانات")}</li>
              </ul>
            </Reveal>
          </div>
          <Reveal delay={340}>
            <div className="callout">
              <strong>{T("Documented cap:", "الحد الموثّق:")}</strong>{" "}
              {T(
                "meta-features on at most 3,000 rows / 40 features; labels from 3-fold CV on at most 1,500 rows. A limitation, not full-data training.",
                "الخصائص الوصفية على 3,000 صف و40 خاصية كحد أقصى؛ والتسميات من تحقق ثلاثي الطيّات على 1,500 صف كحد أقصى. هذا حدّ موثّق وليس تدريبًا على كامل البيانات.",
              )}
            </div>
          </Reveal>
        </div>
      ),
    },
    {
      id: "corpus",
      kicker: T("04 · Data", "٠٤ · البيانات"),
      title: T("The collected meta-dataset", "مجموعة البيانات الوصفية المجمّعة"),
      content: (
        <div>
          <div className="stat-grid">
            <StatCard value="72" label={T("selected datasets", "مجموعة بيانات مختارة")} sub={T("total", "الإجمالي")} delay={60} />
            <StatCard value="50" label={T("classification", "تصنيف")} sub="OpenML-CC18 · suite 99" delay={150} />
            <StatCard value="22" label={T("regression", "انحدار")} sub="OpenML-CTR23 · suite 353" delay={240} />
            <StatCard value="0" label={T("failed collections", "عمليات تجميع فاشلة")} sub={T("35 exclusions recorded", "35 استبعادًا موثقًا")} delay={330} />
          </div>
          <Reveal delay={430}>
            <ul className="bullet-grid">
              <li>{T("Permissive / public licences only; excluded reasons are recorded.", "تراخيص متسامحة/عامة فقط؛ أسباب الاستبعاد موثّقة.")}</li>
              <li>{T("Features come from raw table values, never OpenML quality fields.", "الخصائص من قيم الجدول الخام، وليس من حقول جودة OpenML.")}</li>
              <li>{T("Classification and regression selectors are trained separately.", "مُنتقي التصنيف ومُنتقي الانحدار يُدرَّبان منفصلين.")}</li>
            </ul>
          </Reveal>
        </div>
      ),
    },
    {
      id: "results",
      kicker: T("05 · Measured results", "٠٥ · نتائج مقاسة"),
      title: T("Leave-one-dataset-out evaluation", "التقييم بترك حالة بيانات واحدة خارجًا"),
      content: (
        <div>
          <div className="table-wrap">
            <table className="result-table">
              <thead>
                <tr>
                  <th>{T("Task", "المهمة")}</th>
                  <th>{T("Datasets", "مجموعات")}</th>
                  <th>{T("Learned top-1", "الأول متعلّم")}</th>
                  <th>{T("Learned top-3", "أفضل 3 متعلّم")}</th>
                  <th>{T("Learned regret", "ندم المتعلّم")}</th>
                  <th>{T("Global-best regret", "ندم الأفضل العام")}</th>
                  <th>{T("Chosen method", "الطريقة المختارة")}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{T("Classification", "تصنيف")}</td>
                  <td>50</td>
                  <td>0.300</td>
                  <td>0.720</td>
                  <td>0.05625</td>
                  <td>0.03097</td>
                  <td><span className="tag">{T("baseline", "خط أساس")}</span></td>
                </tr>
                <tr>
                  <td>{T("Regression", "انحدار")}</td>
                  <td>22</td>
                  <td>0.2273</td>
                  <td>0.7727</td>
                  <td>0.26041</td>
                  <td>4.79297</td>
                  <td><span className="tag good">{T("learned", "متعلّم")}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="compare-grid tight">
            <Reveal delay={180} className="panel warn">
              <h3>{T("Classification stays with the baseline", "التصنيف يبقى مع خط الأساس")}</h3>
              <p>
                {T(
                  "The learned selector did not beat global-best normalized regret, so the upload flow keeps the simpler baseline shortlist. Bootstrap 95% CI for learned regret: [0.032, 0.088].",
                  "المُنتقي المتعلّم لم يتجاوز ندم الأفضل العام، لذلك يبقي مسار الرفع القائمة الأساسية الأبسط. فاصل ثقة 95% لندم المتعلّم: [0.032, 0.088].",
                )}
              </p>
            </Reveal>
            <Reveal delay={300} className="panel good">
              <h3>{T("Regression uses the learned selector", "الانحدار يستخدم المُنتقي المتعلّم")}</h3>
              <p>
                {T(
                  "It beat both global-best (4.79297) and the simple rule on mean normalized regret. Top-1 95% CI: [0.045, 0.409]. Evidence remains small.",
                  "تجاوز الأفضل العام (4.79297) والقاعدة البسيطة في متوسط الندم المُعيار. فاصل ثقة 95% لدقة المركز الأول: [0.045, 0.409]. الأدلة ما تزال محدودة.",
                )}
              </p>
            </Reveal>
          </div>
        </div>
      ),
    },
    {
      id: "inference",
      kicker: T("06 · Inference & boundaries", "٠٦ · الاستنتاج والحدود"),
      title: T("Task detection is useful, not airtight", "كشف المهمة مفيد لكنه ليس مضمونًا"),
      content: (
        <div>
          <div className="stat-grid three">
            <StatCard value="1.000" label={T("Task detection (72 datasets)", "كشف المهمة (72 مجموعة)")} sub={T("true target supplied", "مع توفير الهدف الصحيح")} delay={70} />
            <StatCard value="97.2%" label={T("Target inferred (70/72)", "استنتاج الهدف (70/72)")} sub={T("without target supplied", "دون توفير الهدف")} delay={170} />
            <StatCard value="91.7%" label={T("Task + target both right (66/72)", "المهمة والهدف معًا (66/72)")} sub={T("automatic check", "فحص تلقائي")} delay={270} />
          </div>
          <Reveal delay={380}>
            <ul className="bullet-grid">
              <li>{T("Six task errors were discrete numeric regression targets read as classification.", "ستة أخطاء في المهمة كانت أهداف انحدار رقمية متقطعة قُرئت كتصنيف.")}</li>
              <li>{T("Two target misses: forest_fires picked Y; naval_propulsion_plant picked lever_position.", "هدفان خاطئان: forest_fires اختار Y وnaval_propulsion_plant اختار lever_position.")}</li>
              <li>{T("The dashboard makes supervised vs unsupervised an explicit user choice.", "اللوحة تجعل الاختيار بين المُوجَّه وغير المُوجَّه قرارًا صريحًا من المستخدم.")}</li>
              <li>{T("Unsupervised mode performs no target inference at all.", "الوضع غير المُوجَّه لا يستنتج أي عمود هدف إطلاقًا.")}</li>
            </ul>
          </Reveal>
        </div>
      ),
    },
    {
      id: "dashboard",
      kicker: T("07 · Product", "٠٧ · المنتج"),
      title: T("Connected upload dashboard", "لوحة رفع متصلة بالواجهة البرمجية"),
      content: (
        <div>
          <div className="arch-flow" dir="ltr">
            <Reveal delay={70} className="arch-box"><strong>React dashboard</strong><span>explicit mode · bilingual</span></Reveal>
            <span className="arch-arrow">→</span>
            <Reveal delay={170} className="arch-box"><strong>FastAPI</strong><span>/preview · /analyze/*</span></Reveal>
            <span className="arch-arrow">→</span>
            <Reveal delay={270} className="arch-box"><strong>mlselector core</strong><span>pipelines · metrics</span></Reveal>
            <span className="arch-arrow">→</span>
            <Reveal delay={370} className="arch-box"><strong>Meta-model bundle</strong><span>server-side only</span></Reveal>
          </div>
          <div className="compare-grid tight">
            <Reveal delay={470} className="panel">
              <h3>{T("What the user does", "ما يفعله المستخدم")}</h3>
              <ul className="tick-list">
                <li>{T("Chooses supervised or unsupervised explicitly", "يختار المُوجَّه أو غير المُوجَّه صراحةً")}</li>
                <li>{T("Supervised: selects task and target column", "المُوجَّه: يختار المهمة وعمود الهدف")}</li>
                <li>{T("Uploads a plain-text CSV (≤ 15 MB, 50k rows, 250 cols)", "يرفع CSV نصيًا (≤ 15 ميغابايت، 50 ألف صف، 250 عمودًا)")}</li>
              </ul>
            </Reveal>
            <Reveal delay={570} className="panel good">
              <h3>{T("What the API returns", "ما تعيده الواجهة")}</h3>
              <ul className="tick-list">
                <li>{T("Real quick-CV metrics and 95% bootstrap CIs", "مقاييس تحقق سريع حقيقية وفواصل ثقة 95%")}</li>
                <li>{T("Confusion matrix, predicted-vs-actual, or PCA cluster plot", "مصفوفة ارتباك أو فعلي مقابل متنبأ أو رسم PCA")}</li>
                <li>{T("Uploaded pickles and binary files are rejected, never loaded", "تُرفض ملفات pickle والملفات الثنائية ولا تُحمَّل أبدًا")}</li>
              </ul>
            </Reveal>
          </div>
        </div>
      ),
    },
    {
      id: "course",
      kicker: T("08 · Course study", "٠٨ · الدراسة المستقلة"),
      title: T("Independent Breast Cancer Wisconsin study", "دراسة مستقلة على Breast Cancer Wisconsin"),
      content: (
        <div>
          <div className="stat-grid">
            <StatCard value="0.9764" label={T("Best CV F1-macro", "أفضل F1-macro تحقق")} sub={T("Logistic Regression ± 0.0106", "الانحدار اللوجستي ± 0.0106")} delay={60} />
            <StatCard value="0.9825" label={T("Test accuracy", "دقة الاختبار")} sub={T("114 held-out rows", "114 صفًا محجوزًا")} delay={150} />
            <StatCard value="0.9812" label={T("Test F1-macro", "F1-macro للاختبار")} sub={T("569 rows · 30 features", "569 صفًا · 30 خاصية")} delay={240} />
            <StatCard value="0.9954" label={T("Test ROC-AUC", "ROC-AUC للاختبار")} sub={T("fixed seed 42", "بذرة ثابتة 42")} delay={330} />
          </div>
          <Reveal delay={430}>
            <ul className="bullet-grid">
              <li>{T("A separate notebook in notebooks/00_course_study; no TP imports or TP datasets.", "دفتر مستقل في notebooks/00_course_study؛ دون استيراد من التمارين أو استخدام مجموعاتها.")}</li>
              <li>{T("Seven algorithms compared with the same stratified 5-fold CV protocol.", "سبع خوارزميات قُورنت بنفس بروتوكول التحقق الطبقي الخماسي.")}</li>
              <li>{T("Documented limitations: strong feature correlations, single split, educational use only.", "حدود موثقة: ارتباطات قوية بين الخصائص، تقسيم واحد، استخدام تعليمي فقط.")}</li>
            </ul>
          </Reveal>
        </div>
      ),
    },
    {
      id: "conclusion",
      kicker: T("09 · Conclusion", "٠٩ · الخاتمة"),
      title: T("Honest evidence over a confident claim", "أدلة صادقة بدل ادعاء واثق"),
      content: (
        <div>
          <div className="compare-grid">
            <Reveal delay={80} className="panel good">
              <h3>{T("What we built", "ما بنيناه")}</h3>
              <ul className="tick-list">
                <li>{T("Leakage-safe benchmark workflow with real records", "مسار تجريب آمن من التسريب بسجلات حقيقية")}</li>
                <li>{T("Dataset-grouped meta-learning evaluation with baselines and CIs", "تقييم تعلّم وصفي مُجمَّع بخطوط أساس وفواصل ثقة")}</li>
                <li>{T("Separate bilingual dashboard with explicit mode choice", "لوحة ثنائية اللغة منفصلة باختيار صريح للوضع")}</li>
                <li>{T("Independent course-study notebook on breast cancer data", "دفتر دراسة مستقلة على بيانات سرطان الثدي")}</li>
              </ul>
            </Reveal>
            <Reveal delay={220} className="panel warn">
              <h3>{T("What remains limited", "ما يبقى محدودًا")}</h3>
              <ul className="tick-list">
                <li>{T("50 classification and 22 regression datasets: wide uncertainty", "50 مجموعة تصنيف و22 انحدار: عدم يقين واسع")}</li>
                <li>{T("Row/feature caps and 3-fold label protocol", "حدود الصفوف والخصائص وبروتوكول التسمية الثلاثي")}</li>
                <li>{T("Automatic task/target detection is not perfect", "الكشف التلقائي عن المهمة والهدف ليس كاملًا")}</li>
                <li>{T("Upload quick-CV is confirmation, not a locked benchmark", "التحقق السريع عند الرفع تأكيد وليس معيارًا مقفلًا")}</li>
              </ul>
            </Reveal>
          </div>
          <Reveal delay={380}>
            <p className="closing-quote">
              {T(
                "Next: more datasets, repeated grouped validation, calibration checks, and cost-aware selection — only when evidence supports each claim.",
                "التالي: مزيد من مجموعات البيانات، تحقق مُجمَّع متكرر، فحوص معايرة، واختيار يراعي الكلفة — فقط عندما تدعم الأدلة كل ادعاء.",
              )}
            </p>
          </Reveal>
        </div>
      ),
    },
  ];
}
