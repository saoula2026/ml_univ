import "./styles.css";

const stages = [
  ["01", "ملف البيانات", "Dataset", "blue"],
  ["02", "ملامح قابلة للفحص", "Profile", "violet"],
  ["03", "ثلاثة مرشحين", "Rules shortlist", "amber"],
  ["04", "اختيار بالتحقق المتقاطع", "Training CV", "violet"],
  ["05", "تقييم نهائي للفائز فقط", "Winner holdout", "green"],
];

function Workflow() {
  return <div className="flow" aria-label="مسار التجربة من ملف البيانات إلى تقييم الفائز">
    {stages.map(([num, ar, en, color], i) => <div className={`flow-step ${color}`} key={num}>
      <span className="flow-num">{num}</span><div><strong>{ar}</strong><small>{en}</small></div>
      {i < stages.length - 1 && <span className="connector" aria-hidden="true">↓</span>}
    </div>)}
  </div>;
}

function EvidenceSketch() {
  return <div className="evidence-sketch" role="img" aria-label="ثلاثة مرشحين تقارنهم درجات CV، ثم يصل فائز واحد إلى holdout">
    <div className="candidate"><span>مرشح أ</span><i style={{ width: "72%" }}/></div>
    <div className="candidate"><span>مرشح ب</span><i style={{ width: "88%" }}/></div>
    <div className="candidate"><span>مرشح ج</span><i style={{ width: "65%" }}/></div>
    <div className="cv-bracket">مقارنة CV على بيانات التدريب</div>
    <div className="winner-line"><b>الفائز وفق CV</b><span>→</span><b className="holdout">Holdout مرة واحدة</b></div>
    <p>رسم توضيحي للبروتوكول — لا يعرض نتائج نموذج</p>
  </div>;
}

export default function App() {
  return <main className="page" dir="rtl" lang="ar">
    <header className="masthead"><span>مشروع جامعي · تعلم آلي</span><span>مسار منهجي قابل للمراجعة</span></header>
    <section className="hero">
      <div><p className="kicker">اختيار الخوارزمية يبدأ من طريقة التقييم</p>
        <h1>من ملف البيانات<br/>إلى قرار يمكن تبريره</h1>
        <p className="lede">سير عمل يقارن خوارزميات المقرر على دليل التدريب، ويحمي مجموعة الاختبار حتى تثبيت الفائز.</p>
      </div>
      <div className="hero-rule"><span>قاعدة الحوكمة</span><strong>لا يرى الخاسرون<br/>نتيجة الاختبار النهائي</strong></div>
    </section>
    <section className="workflow-section">
      <div className="section-heading"><span>01 / المسار</span><h2>كل مرحلة تترك دليلاً للمرحلة التالية</h2></div>
      <Workflow />
    </section>
    <section className="decision-section">
      <div className="section-heading"><span>02 / الاختيار</span><h2>القواعد تقترح؛ CV يقرر</h2></div>
      <div className="decision-grid"><div><p>ملامح الجدول — مثل عدد الصفوف والأعمدة وتوازن الفئات — توجه shortlist صغيرة مع سبب مكتوب.</p><p>بعدها تُضبط المرشحات على folds التدريب فقط. متوسط CV هو أداة الاختيار؛ holdout ليس أداة ترتيب.</p><p className="caveat">القواعد شفافة لكنها ليست متعلّماً عاماً، والاقتراح ليس ضماناً للأداء.</p></div><EvidenceSketch /></div>
    </section>
    <section className="scope-section">
      <div className="section-heading"><span>03 / الحدود</span><h2>ما الذي تقوله النتيجة؟ وما الذي لا تقوله؟</h2></div>
      <div className="scope-columns"><article><b className="scope-mark green-mark">ضمن النطاق</b><p>تصنيف وانحدار بإجراءات تحقق محددة؛ وتجميع بأدلة داخلية مع فصل نقاط الضجيج.</p></article><article><b className="scope-mark red-mark">ليس ادعاءً</b><p>لا يوجد نموذج meta-learning متدرّب، ولا ضمان تعميم على جداول لم تُختبر.</p></article><article><b className="scope-mark amber-mark">حدّ عملي</b><p>استنتاج المهمة والهدف آلياً heuristic؛ تُعرض الثقة والسبب قبل التشغيل.</p></article></div>
    </section>
    <footer className="endnote"><span>Stage A</span><p>قيمة التجربة في وضوح الدليل وحدوده، لا في وعدٍ أكبر من البيانات.</p></footer>
  </main>;
}
