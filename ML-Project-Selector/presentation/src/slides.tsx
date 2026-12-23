import { lazy, Suspense, type ReactNode } from "react";
import type { Lang } from "./evidence";
import {
  AnatomyDiagram, CorpusDonut, FixtureMatrix, GaugeBars,
  InferenceBars, LodoGrid, PipelineStrip, RegretForest, Roadmap, SplitBar, TopBars,
} from "./figures";

// Three.js in its own async chunk — only loaded on the question slide.
const FeatureSpace3D = lazy(() => import("./FeatureSpace3D").then((m) => ({ default: m.FeatureSpace3D })));

export type { Lang };

export interface SlideDef { id: string; kicker: string; title: string; content: ReactNode }

function Reveal({ delay = 0, className = "", children }: { delay?: number; className?: string; children: ReactNode }) {
  return <div className={`reveal ${className}`} style={{ animationDelay: `${delay}ms` }}>{children}</div>;
}

function StatCard({ value, label, sub, delay = 0 }: { value: string; label: string; sub?: string; delay?: number }) {
  return (
    <Reveal delay={delay} className="stat-card"><b>{value}</b><span>{label}</span>{sub && <small>{sub}</small>}</Reveal>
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
          <Reveal delay={120}><p className="hero-sub">
            {T("A leakage-safe benchmark, then a meta-learning selector — validated leave-one-dataset-out.",
              "تجريب آمن من التسريب، ثم مُنتقي بالتعلّم الوصفي — مُقيَّم بترك مجموعة بيانات واحدة خارجًا.")}
          </p></Reveal>
          <Reveal delay={260}><PipelineStrip lang={lang} /></Reveal>
          <Reveal delay={420}>
            <div className="author-card">
              <div><strong>SAOULA YOUCEF ABDERRAZAK</strong><span>{T("Artificial Intelligence · Master 1", "الذكاء الاصطناعي · ماستر 1")}</span></div>
              <div><strong>Ahmed Ben Yahia Elwancharissi University</strong><span>Tissemsilt</span></div>
            </div>
          </Reveal>
        </div>
      ),
    },
    {
      id: "roadmap",
      kicker: T("Roadmap", "خارطة الطريق"),
      title: T("One question, two stages, measured evidence", "سؤال واحد، مرحلتان، وأدلة مقاسة"),
      content: <Reveal delay={100}><Roadmap lang={lang} /></Reveal>,
    },
    {
      id: "question",
      kicker: T("01 · Research question", "٠١ · السؤال البحثي"),
      title: T("Choosing an algorithm is a dataset-level decision", "اختيار الخوارزمية قرار على مستوى مجموعة البيانات"),
      content: (
        <div>
          <Reveal delay={80}><AnatomyDiagram lang={lang} /></Reveal>
          <Reveal delay={220}>
            <div className="compare-grid tight fig-spaced">
              <div className="panel neutral">
                <Suspense fallback={<div className="fig-3d-canvas fig-3d-loading" aria-hidden="true" />}>
                  <FeatureSpace3D lang={lang} />
                </Suspense>
              </div>
              <div className="panel accent fig-side-note">
                <h3>{T("The unit of learning changes", "تتغير وحدة التعلّم")}</h3>
                <div className="fig-unit-rows">
                  <div><b>{T("Row", "الصف")}</b><span>{T("example → model predicts rows", "مثال ← نموذج يتنبأ بالصفوف")}</span></div>
                  <div><b>{T("Dataset", "المجموعة")}</b><span>{T("meta-example → selector recommends algorithms", "مثال وصفي ← مُنتقي يوصي بالخوارزميات")}</span></div>
                </div>
                <p className="takeaway">{T("Rows of one dataset never become separate meta-examples.", "صفوف المجموعة الواحدة لا تصبح أمثلة وصفية منفصلة أبدًا.")}</p>
              </div>
            </div>
          </Reveal>
        </div>
      ),
    },
    {
      id: "pipeline",
      kicker: T("02 · Stage A — Benchmark protocol", "٠٢ · المرحلة أ — بروتوكول التجريب"),
      title: T("A governed, leakage-safe benchmark", "تجريب محكوم وآمن من التسريب"),
      content: (
        <div>
          <Reveal delay={80}><SplitBar lang={lang} /></Reveal>
          <div className="flow-steps fig-spaced">
            {[
              [T("Profile", "الملف"), T("missingness · duplicates · balance · scale", "المفقودات · التكرار · التوازن · المقياس")],
              [T("Pipelines", "الخطوط"), T("impute / scale / encode — inside Pipeline", "تعويض / مقياس / ترميز — داخل Pipeline")],
              [T("CV on train", "تحقق على التدريب"), T("stratified or K-fold, folds only", "طبقي أو K-fold، على الطيّات فقط")],
              [T("Rank honestly", "ترتيب صادق"), T("mean CV · task metric · ties flagged", "متوسط CV · مقياس المهمة · تعادل مُعلَّم")],
              [T("Holdout once", "اختبار مرة واحدة"), T("locked after every choice", "مقفل بعد تثبيت كل اختيار")],
              [T("Reports", "التقارير"), T("real records · reproducible", "سجلات حقيقية · قابلة للتكرار")],
            ].map(([head, sub], i) => (
              <Reveal key={head} delay={120 + i * 90} className="flow-step">
                <span className="step-num">{i + 1}</span><strong>{head}</strong><small>{sub}</small>
              </Reveal>
            ))}
          </div>
          <Reveal delay={700}><p className="takeaway">{T("No composite score: F1-macro · RMSE · silhouette — by task.", "لا درجة مركّبة: F1-macro · RMSE · Silhouette — حسب المهمة.")}</p></Reveal>
        </div>
      ),
    },
    {
      id: "protocol",
      kicker: T("03 · Stage B — Meta-example & LODO", "٠٣ · المرحلة ب — المثال الوصفي وLODO"),
      title: T("Validation groups by dataset — never by row", "التحقق يُجمَّع حسب المجموعة — لا حسب الصف"),
      content: (
        <div className="compare-grid">
          <Reveal delay={80} className="panel">
            <h3>{T("Anatomy of one meta-example", "بنية المثال الوصفي الواحد")}</h3>
            <pre className="code-card" dir="ltr">{`dataset_id, task
  ├─ meta-features (raw table)
  │    cardinality · entropy · skewness
  │    correlations · landmarker CV
  └─ label = best algorithm
       3-fold CV, capped table`}</pre>
            <div className="callout"><strong>{T("Documented caps:", "الحدود الموثّقة:")}</strong>{" "}
              {T("meta-features ≤ 3,000 rows / 40 features · labels ≤ 1,500 rows. A limitation, not full-data training.",
                "الخصائص ≤ 3,000 صف / 40 خاصية · التسميات ≤ 1,500 صف. حدّ موثّق وليس تدريبًا كاملًا.")}
            </div>
          </Reveal>
          <Reveal delay={200} className="panel accent">
            <h3>{T("Leave-one-dataset-out", "ترك مجموعة واحدة خارجًا (LODO)")}</h3>
            <LodoGrid lang={lang} />
          </Reveal>
        </div>
      ),
    },
    {
      id: "corpus",
      kicker: T("04 · Meta-dataset", "٠٤ · المجموعة الوصفية"),
      title: T("72 datasets become comparable meta-examples", "تتحول 72 مجموعة إلى أمثلة وصفية قابلة للمقارنة"),
      content: (
        <div className="compare-grid">
          <Reveal delay={100}><CorpusDonut lang={lang} /></Reveal>
          <Reveal delay={240}>
            <ul className="bullet-grid fig-bullets">
              <li>{T("Permissive / public licences only; every exclusion reason recorded.", "تراخيص متسامحة/عامة فقط؛ كل استبعاد موثّق السبب.")}</li>
              <li>{T("Meta-features from raw values — never OpenML quality fields.", "الخصائص من القيم الخام — لا من حقول جودة OpenML.")}</li>
              <li>{T("Classification and regression selectors trained separately.", "مُنتقيَا التصنيف والانحدار يُدرَّبان منفصلين.")}</li>
            </ul>
          </Reveal>
        </div>
      ),
    },
    {
      id: "results",
      kicker: T("05 · Measured results — LODO", "٠٥ · نتائج مقاسة — LODO"),
      title: T("Regret — not accuracy alone — picks the rule", "الندم — لا الدقة وحدها — يختار القاعدة"),
      content: (
        <div>
          <Reveal delay={80}><TopBars lang={lang} /></Reveal>
          <Reveal delay={240}><RegretForest lang={lang} /></Reveal>
        </div>
      ),
    },
    {
      id: "inference",
      kicker: T("06 · Inference & boundaries", "٠٦ · الاستنتاج والحدود"),
      title: T("Task detection is useful, not airtight", "كشف المهمة مفيد لكنه ليس مضمونًا"),
      content: (
        <div>
          <Reveal delay={100}><InferenceBars lang={lang} /></Reveal>
          <Reveal delay={300}>
            <p className="takeaway">{T("So the dashboard makes supervised vs unsupervised an explicit user choice — unsupervised mode infers no target at all.",
              "لذلك تجعل اللوحة الاختيار بين المُوجَّه وغير المُوجَّه قرارًا صريحًا — والوضع غير المُوجَّه لا يستنتج أي هدف.")}</p>
          </Reveal>
        </div>
      ),
    },
    {
      id: "product",
      kicker: T("07 · Product evidence", "٠٧ · أدلة المنتج"),
      title: T("Connected dashboard, bounded demo evidence", "لوحة متصلة، وأدلة تجريبية محدودة"),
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
          <Reveal delay={480}><FixtureMatrix lang={lang} /></Reveal>
        </div>
      ),
    },
    {
      id: "course",
      kicker: T("08 · Independent course study", "٠٨ · الدراسة المستقلة"),
      title: T("Breast Cancer Wisconsin — same honest protocol", "سرطان الثدي Wisconsin — نفس البروتوكول الصادق"),
      content: (
        <div>
          <div className="stat-grid">
            <StatCard value="0.9764" label={T("Best CV F1-macro", "أفضل F1-macro تحقق")} sub={T("Logistic Regression ± 0.0106", "الانحدار اللوجستي ± 0.0106")} delay={60} />
            <StatCard value="569" label={T("rows · 30 features", "صفًا · 30 خاصية")} sub={T("independent notebook", "دفتر مستقل")} delay={150} />
            <StatCard value="7" label={T("algorithms compared", "خوارزميات قُورنت")} sub={T("stratified 5-fold CV", "تحقق طبقي خماسي")} delay={240} />
            <StatCard value="114" label={T("held-out test rows", "صفوف اختبار محجوزة")} sub={T("fixed seed 42", "بذرة ثابتة 42")} delay={330} />
          </div>
          <Reveal delay={420}><GaugeBars lang={lang} /></Reveal>
          <Reveal delay={560}><p className="takeaway">{T("Separate notebook, no TP imports. Limits: correlated features, single split, educational use.",
            "دفتر مستقل دون استيراد من التمارين. الحدود: خصائص مرتبطة، تقسيم واحد، استخدام تعليمي.")}</p></Reveal>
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
              <h3>✓ {T("What we built", "ما بنيناه")}</h3>
              <ul className="tick-list">
                <li>{T("Leakage-safe benchmark, real records", "تجريب آمن من التسريب بسجلات حقيقية")}</li>
                <li>{T("Grouped meta-learning + baselines + 95% CIs", "تعلّم وصفي مُجمَّع + خطوط أساس + فواصل 95%")}</li>
                <li>{T("Bilingual dashboard, explicit mode choice", "لوحة ثنائية اللغة باختيار صريح للوضع")}</li>
                <li>{T("Independent course-study notebook", "دفتر دراسة مستقلة")}</li>
              </ul>
            </Reveal>
            <Reveal delay={220} className="panel warn">
              <h3>⚠ {T("What stays limited", "ما يبقى محدودًا")}</h3>
              <ul className="tick-list">
                <li>{T("50 + 22 datasets — wide uncertainty (see whiskers)", "50 + 22 مجموعة — عدم يقين واسع (انظر الأشرطة)")}</li>
                <li>{T("Row/feature caps, 3-fold labelling", "حدود الصفوف/الخصائص، تسمية ثلاثية الطيّات")}</li>
                <li>{T("Automatic task/target detection imperfect", "كشف المهمة/الهدف التلقائي غير كامل")}</li>
                <li>{T("Upload quick-CV ≠ locked benchmark", "التحقق السريع عند الرفع ≠ معيار مقفل")}</li>
              </ul>
            </Reveal>
          </div>
          <Reveal delay={380}><p className="closing-quote">
            {T("Next: more datasets · repeated grouped validation · calibration · cost-aware selection — each only when evidence supports it.",
              "التالي: مزيد من المجموعات · تحقق مُجمَّع متكرر · معايرة · اختيار يراعي الكلفة — فقط عندما تدعمها الأدلة.")}
          </p></Reveal>
        </div>
      ),
    },
  ];
}
