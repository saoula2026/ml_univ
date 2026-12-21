import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./styles.css";
import chart from "./training.json";

const stages = [
  {
    en: "Why a workflow?",
    ar: "لماذا نحتاج مساراً؟",
    noteEn:
      "A CSV does not tell us its task, its target, or which comparison is fair. The project turns those hidden choices into visible steps.",
    noteAr:
      "ملف CSV لا يخبرنا بمهمته ولا بمتغيره الهدف ولا بالمقارنة العادلة. يحوّل المشروع هذه الاختيارات الخفية إلى خطوات مرئية.",
  },
  {
    en: "Who is affected?",
    ar: "من يتأثر؟",
    noteEn:
      "The immediate user is a student or researcher with a tabular CSV. Their risk is not only a poor model; it is an untraceable decision.",
    noteAr:
      "المستخدم المباشر طالب أو باحث لديه ملف CSV جدولي. الخطر ليس نموذجاً ضعيفاً فقط، بل قراراً لا يمكن تتبعه.",
  },
  {
    en: "Separate the roles",
    ar: "افصل الأدوار",
    noteEn:
      "Rules can suggest candidates. Training CV selects among measured candidates. Holdout confirms only the selected winner.",
    noteAr:
      "يمكن للقواعد اقتراح المرشحين. يختار CV للتدريب بين المرشحين المقاسين. يؤكد Holdout الفائز المختار فقط.",
  },
  {
    en: "How the data moves",
    ar: "كيف تتحرك البيانات؟",
    noteEn:
      "The order matters: inspect, review assumptions, split, fit fold-local transformations, compare CV, then cross the holdout gate once.",
    noteAr:
      "الترتيب مهم: افحص، راجع الافتراضات، اقسم، لائم التحويلات داخل الطية، قارن CV، ثم اعبر بوابة Holdout مرة واحدة.",
  },
  {
    en: "Three tasks, three evidence types",
    ar: "ثلاث مهام، ثلاثة أنواع من الأدلة",
    noteEn:
      "Classification, regression, and clustering do not share one universal score. The task changes what counts as evidence.",
    noteAr:
      "التصنيف والانحدار والتجميع لا تشترك في درجة عالمية واحدة. المهمة تغيّر معنى الدليل.",
  },
  {
    en: "Why protect the test?",
    ar: "لماذا نحمي الاختبار؟",
    noteEn:
      "If the holdout influences selection, it is no longer an honest final check. The current orchestration evaluates the selected supervised winner once.",
    noteAr:
      "إذا أثّر Holdout في الاختيار، فلن يعود فحصاً نهائياً نزيهاً. يقيّم التنفيذ الحالي الفائز الإشرافي المختار مرة واحدة.",
  },
  {
    en: "What did the example show?",
    ar: "ماذا أظهر المثال؟",
    noteEn:
      "These are seven training RMSE values from the TP2 coursework CSV, not CV scores. A smaller training error alone cannot select a model. Holdout comparisons are deliberately omitted; this is not validation of the selector.",
    noteAr:
      "هذه قيم RMSE للتدريب المسجلة للنماذج السبعة في ملف TP2، وليست نتائج تحقق متقاطع. انخفاض خطأ التدريب وحده لا يختار النموذج. حُذفت مقارنات الاختبار المحجوز عمداً؛ المثال لا يثبت صلاحية المحدد.",
  },
  {
    en: "What do we know?",
    ar: "ما الذي نعرفه؟",
    noteEn:
      "We have a governed, inspectable workflow. We do not have a trained meta-selector or unseen-dataset generalization evidence.",
    noteAr:
      "لدينا مسار منضبط قابل للفحص. لا نملك محدداً وصفياً متدرباً ولا دليلاً على التعميم لبيانات جديدة.",
  },
];

function tx(ar: boolean, en: string, arabic: string) {
  return ar ? arabic : en;
}
function L({ children }: { children: ReactNode }) {
  return <bdi dir="ltr">{children}</bdi>;
}

function Maze({
  ar,
  step,
  setStep,
}: {
  ar: boolean;
  step: number;
  setStep: (n: number) => void;
}) {
  return (
    <div className="visual maze-visual" onClick={() => undefined}>
      <div className="maze-mobile">
        <div className="maze-mobile-root"><strong>CSV</strong><small>{tx(ar, "one table", "جدول واحد")}</small></div>
        <div className={`maze-mobile-pair ${step >= 1 ? "selected" : ""}`}>
          <div><strong>{tx(ar, "target?", "الهدف؟")}</strong><small>{tx(ar, "assumption", "افتراض")}</small></div>
          <div><strong>{tx(ar, "fair split?", "تقسيم عادل؟")}</strong><small>{tx(ar, "protocol", "بروتوكول")}</small></div>
        </div>
        <div className={`maze-mobile-pair ${step >= 2 ? "selected" : ""}`}>
          <div><strong>{tx(ar, "evidence", "الدليل")}</strong><small>{tx(ar, "compare", "قارن")}</small></div>
          <div><strong>{tx(ar, "decision", "القرار")}</strong><small>{tx(ar, "traceable", "قابل للتتبع")}</small></div>
        </div>
      </div>
      <svg
        viewBox="0 0 1000 540"
        role="img"
        aria-label={tx(ar, "CSV decision maze", "متاهة قرار ملف CSV")}
      >
        <path
          className="svg-line"
          d="M120 270H315M315 270V120M315 270V420M315 120H500M315 420H500"
        />
        <path
          className={`svg-line ${step >= 2 ? "revealed" : ""}`}
          d="M500 120H720M500 420H720"
        />
        <circle className="svg-root" cx="120" cy="270" r="62" />
        <text x="120" y="262" className="svg-big">
          CSV
        </text>
        <text x="120" y="294" className="svg-small">
          {tx(ar, "one table", "جدول واحد")}
        </text>
        <g className={step >= 1 ? "revealed" : "muted-svg"}>
          <rect
            x="500"
            y="70"
            width="220"
            height="100"
            rx="18"
            className="svg-card blue-card"
          />
          <text x="610" y="112" className="svg-label">
            {tx(ar, "target?", "الهدف؟")}
          </text>
          <text x="610" y="142" className="svg-small">
            {tx(ar, "assumption", "افتراض")}
          </text>
        </g>
        <g className={step >= 1 ? "revealed" : "muted-svg"}>
          <rect
            x="500"
            y="370"
            width="220"
            height="100"
            rx="18"
            className="svg-card amber-card"
          />
          <text x="610" y="412" className="svg-label">
            {tx(ar, "fair split?", "تقسيم عادل؟")}
          </text>
          <text x="610" y="442" className="svg-small">
            {tx(ar, "protocol", "بروتوكول")}
          </text>
        </g>
        <g className={step >= 2 ? "revealed" : "muted-svg"}>
          <rect
            x="760"
            y="70"
            width="170"
            height="100"
            rx="18"
            className="svg-card green-card"
          />
          <text x="845" y="112" className="svg-label">
            {tx(ar, "evidence", "الدليل")}
          </text>
          <text x="845" y="142" className="svg-small">
            {tx(ar, "compare", "قارن")}
          </text>
        </g>
        <g className={step >= 2 ? "revealed" : "muted-svg"}>
          <rect
            x="760"
            y="370"
            width="170"
            height="100"
            rx="18"
            className="svg-card violet-card"
          />
          <text x="845" y="412" className="svg-label">
            {tx(ar, "decision", "القرار")}
          </text>
          <text x="845" y="442" className="svg-small">
            {tx(ar, "traceable", "قابل للتتبع")}
          </text>
        </g>
      </svg>
      <button
        className="visual-control"
        onClick={(e) => {
          e.stopPropagation();
          setStep(Math.min(2, step + 1));
        }}
      >
        {step < 2
          ? tx(ar, "Open the next branch", "افتح المسار التالي")
          : tx(ar, "Path revealed", "المسار مكشوف")}
      </button>
    </div>
  );
}

function StakeholderTree({
  ar,
  open,
  setOpen,
}: {
  ar: boolean;
  open: number;
  setOpen: (n: number) => void;
}) {
  const branches = [
    [
      tx(ar, "Student / researcher", "طالب / باحث"),
      tx(ar, "Needs a defensible comparison", "يحتاج مقارنة قابلة للتبرير"),
    ],
    [
      tx(ar, "CSV data", "بيانات CSV"),
      tx(
        ar,
        "May hide task and target ambiguity",
        "قد تخفي غموض المهمة والهدف",
      ),
    ],
    [
      tx(ar, "Jury / reader", "لجنة / قارئ"),
      tx(ar, "Needs the protocol and limits", "يحتاج البروتوكول والحدود"),
    ],
  ];
  return (
    <div className="visual tree-visual">
      <div className="tree-root">
        {tx(ar, "One CSV user", "مستخدم ملف CSV")}
      </div>
      <div className="tree-trunk" />
      <div className="tree-branches">
        {branches.map((b, i) => (
          <button
            key={i}
            className={`tree-branch ${open === i ? "open" : ""}`}
            onClick={() => setOpen(open === i ? -1 : i)}
          >
            <span className="branch-dot" />
            <strong>{b[0]}</strong>
            <small>
              {open === i ? b[1] : tx(ar, "Click to open", "اضغط لفتح الفرع")}
            </small>
          </button>
        ))}
      </div>
    </div>
  );
}

function Roles({
  ar,
  reveal,
  setReveal,
}: {
  ar: boolean;
  reveal: number;
  setReveal: (n: number) => void;
}) {
  const cards = [
    [
      tx(ar, "1 · Rules", "1 · القواعد"),
      tx(ar, "Suggest", "اقتراح"),
      tx(ar, "Explicit reasons", "أسباب صريحة"),
      "#245bb5",
    ],
    [
      tx(ar, "2 · CV", "2 · CV"),
      tx(ar, "Select", "اختيار"),
      tx(ar, "Training evidence", "دليل التدريب"),
      "#6b49aa",
    ],
    [
      tx(ar, "3 · Holdout", "3 · Holdout"),
      tx(ar, "Confirm", "تأكيد"),
      tx(ar, "Winner only", "الفائز فقط"),
      "#16704d",
    ],
  ];
  return (
    <div className="visual roles-visual">
      <div className="role-flow">
        {cards.map((c, i) => (
          <div
            key={i}
            className={`role-card ${reveal >= i ? "revealed" : ""}`}
            style={{ "--role": c[3] } as CSSProperties}
          >
            <span>{c[0]}</span>
            <strong>{c[1]}</strong>
            <small>
              {reveal >= i ? c[2] : tx(ar, "Click to reveal", "اضغط للإظهار")}
            </small>
            {i < 2 && <i aria-hidden="true">{ar ? "←" : "→"}</i>}
          </div>
        ))}
      </div>
      <button
        className="visual-control"
        onClick={() => setReveal(Math.min(2, reveal + 1))}
      >
        {reveal < 2
          ? tx(ar, "Reveal next role", "إظهار الدور التالي")
          : tx(ar, "Roles connected", "الأدوار متصلة")}
      </button>
    </div>
  );
}

function DataFlow({
  ar,
  packet,
  setPacket,
}: {
  ar: boolean;
  packet: number;
  setPacket: (n: number) => void;
}) {
  const nodes = [
    [tx(ar, "Inspect", "فحص"), tx(ar, "schema + profile", "المخطط + الخصائص")],
    [tx(ar, "Review", "مراجعة"), tx(ar, "task + target", "المهمة + الهدف")],
    [tx(ar, "Train / CV", "تدريب / CV"), tx(ar, "fold-local", "داخل الطية")],
    [tx(ar, "Winner", "الفائز"), tx(ar, "ranked by CV", "مرتب بـ CV")],
    [tx(ar, "Holdout", "Holdout"), tx(ar, "once", "مرة واحدة")],
  ];
  return (
    <div className="visual flow-visual">
      <div
        className="flow-mobile"
        aria-label={tx(ar, "Data flow sequence", "تسلسل حركة البيانات")}
      >
        {nodes.map((node, i) => (
          <div
            key={i}
            className={`flow-mobile-node ${packet >= i ? "active" : ""}`}
          >
            <span>{i + 1}</span>
            <strong>{node[0]}</strong>
            <small>{node[1]}</small>
          </div>
        ))}
      </div>
      <div className="flow-svg-wrap">
        <svg
          viewBox="0 0 1100 360"
          role="img"
          aria-label={tx(ar, "Animated data flow", "حركة البيانات المتحركة")}
        >
          <path d="M100 180H1000" className="track-line" />
          {nodes.map((n, i) => (
            <g
              key={i}
              className={packet >= i ? "flow-revealed" : "flow-hidden"}
            >
              <circle
                cx={100 + i * 225}
                cy="180"
                r="55"
                className={`flow-circle flow-${i}`}
              />
              <text x={100 + i * 225} y="174" className="flow-label">
                {n[0]}
              </text>
              <text x={100 + i * 225} y="199" className="flow-small">
                {n[1]}
              </text>
            </g>
          ))}
          {packet >= 0 && (
            <circle
              cx={100 + packet * 225}
              cy="180"
              r="12"
              className="packet"
            />
          )}
        </svg>
      </div>
      <div className="flow-caption">
        <span>
          {packet < 4
            ? tx(ar, "Click to move the data", "اضغط لتحريك البيانات")
            : tx(ar, "Flow complete", "اكتمل المسار")}
        </span>
        <button
          className="visual-control"
          onClick={() => setPacket(packet === 4 ? 0 : packet + 1)}
        >
          {packet < 4
            ? tx(ar, "Next step", "الخطوة التالية")
            : tx(ar, "Replay", "إعادة التشغيل")}
        </button>
      </div>
    </div>
  );
}

function TaskTree({
  ar,
  open,
  setOpen,
}: {
  ar: boolean;
  open: number;
  setOpen: (n: number) => void;
}) {
  const branches = [
    [
      tx(ar, "Classification", "التصنيف"),
      "macro F1",
      tx(ar, "classes", "فئات"),
      "#245bb5",
    ],
    [
      tx(ar, "Regression", "الانحدار"),
      "RMSE",
      tx(ar, "quantity", "كمية"),
      "#6b49aa",
    ],
    [
      tx(ar, "Clustering", "التجميع"),
      "silhouette",
      tx(ar, "no target", "بلا هدف"),
      "#925b08",
    ],
  ];
  return (
    <div className="visual task-tree">
      <div className="task-root">
        {tx(ar, "What is the task?", "ما المهمة؟")}
      </div>
      <div className="task-stem" />
      <div className="task-branches">
        {branches.map((b, i) => (
          <button
            key={i}
            className={`task-branch ${open === i ? "revealed" : ""}`}
            aria-pressed={open === i}
            style={{ "--branch": b[3] } as CSSProperties}
            onClick={() => setOpen(i)}
          >
            <span>{i + 1}</span>
            <strong>{b[0]}</strong>
            <small>
              <L>{b[1]}</L> · {b[2]}
            </small>
          </button>
        ))}
      </div>
      <button
        className="visual-control"
        onClick={() => setOpen((open + 1) % 3)}
      >
        {tx(ar, "Highlight next task", "أبرز المهمة التالية")}
      </button>
    </div>
  );
}

function Holdout({
  ar,
  fold,
  setFold,
}: {
  ar: boolean;
  fold: number;
  setFold: (n: number) => void;
}) {
  return (
    <div className="visual holdout-visual">
      <div className="holdout-grid" dir="ltr">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="fold-row">
            {[0, 1, 2, 3, 4].map((j) => (
              <span
                key={j}
                className={`${j === i ? "validation" : "train"} ${i === fold ? "active-fold" : "quiet"}`}
              >
                {j === i ? "V" : "T"}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="gate-scene">
        <img src="/images/locked-evidence-placeholder.svg" alt="" />
        <div className="gate-overlay">
          <span>{tx(ar, "Protected gate", "بوابة محمية")}</span>
          <strong>{tx(ar, "Winner only", "الفائز فقط")}</strong>
        </div>
      </div>
      <div className="holdout-actions">
        <span>
          {tx(
            ar,
            "Choose a fold to see selection",
            "اختر طية لترى أين يحدث الاختيار",
          )}
        </span>
        <div>
          {[0, 1, 2, 3, 4].map((i) => (
            <button
              key={i}
              aria-pressed={fold === i}
              onClick={() => setFold(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Chart({
  ar,
  reveal,
  setReveal,
}: {
  ar: boolean;
  reveal: number;
  setReveal: (n: number) => void;
}) {
  return (
    <div className="visual chart-visual">
      <h2>{tx(ar, "Training RMSE · not CV", "RMSE التدريب · ليس CV")}</h2>
      <div className="training-chart" dir="ltr">
        {(chart as [string, number][]).map(([name, value], i) => (
          <button
            key={name}
            className="training-row"
            onClick={() => setReveal(i)}
            aria-label={`${name} training RMSE ${value}`}
            aria-pressed={i === reveal}
          >
            <span>{name}</span>
            <span className="training-track">
              <span
                className="training-bar"
                style={{ width: `${(value / 70) * 100}%` }}
              />
            </span>
            <b>{value.toFixed(2)}</b>
          </button>
        ))}
        <div className="training-axis">
          <div className="training-ticks">
          <span>0</span>
          <span>35</span>
          <span>70</span>
          </div>
        </div>
      </div>
      <div className="chart-footer">
        <span>
          {tx(
            ar,
            "Training fit alone does not select a model.",
            "ملاءمة التدريب وحدها لا تختار النموذج.",
          )}
        </span>
        <small>
          <L>TP2 · model_comparison.csv · Train RMSE</L>
        </small>
      </div>
    </div>
  );
}

function Limits({
  ar,
  reveal,
  setReveal,
}: {
  ar: boolean;
  reveal: number;
  setReveal: (n: number) => void;
}) {
  const left = [
    tx(ar, "CSV inspection", "فحص CSV"),
    tx(ar, "Editable heuristic settings", "إعدادات استدلالية قابلة للتعديل"),
    tx(ar, "CV-ranked benchmark", "مقارنة مرتبة بـ CV"),
  ];
  const right = [
    tx(ar, "No trained meta-selector", "لا محدد وصفي متدرب"),
    tx(ar, "No unseen-dataset hit rate", "لا معدل إصابة لبيانات جديدة"),
    tx(ar, "Clustering stability open", "استقرار التجميع غير مكتمل"),
  ];
  return (
    <div className="visual limits-visual">
      <button
        className="limit-panel known"
        aria-pressed={reveal >= 1}
        onClick={() => setReveal(Math.max(1, reveal))}
      >
        <span>{tx(ar, "Established", "نعرفه")}</span>
        {left.map((x, i) => (
          <strong key={i} className={reveal >= 1 ? "revealed" : ""}>
            {x}
          </strong>
        ))}
      </button>
      <div className="limit-balance">{reveal >= 2 ? <span>↔</span> : "?"}</div>
      <button className="limit-panel unknown" aria-pressed={reveal >= 2} onClick={() => setReveal(2)}>
        <span>{tx(ar, "Not established", "لا نثبته")}</span>
        {right.map((x, i) => (
          <strong key={i} className={reveal >= 2 ? "revealed" : ""}>
            {x}
          </strong>
        ))}
      </button>
      <button
        className="visual-control"
        onClick={() => setReveal(reveal >= 2 ? 0 : reveal + 1)}
      >
        {reveal < 2
          ? tx(ar, "Highlight the boundary", "أبرز الحدود")
          : tx(ar, "Reset emphasis", "إعادة ضبط الإبراز")}
      </button>
    </div>
  );
}

function SpeakerNotes({
  ar,
  note,
  visible,
}: {
  ar: boolean;
  note: string;
  visible: boolean;
}) {
  return (
    <aside
      className="speaker-notes"
      aria-label={ar ? "ملاحظات المتحدث" : "Speaker notes"}
      aria-hidden={!visible}
    >
      <span>{ar ? "ملاحظات المتحدث" : "Speaker notes"}</span>
      <p>{note}</p>
    </aside>
  );
}

export default function App() {
  const [ar, setAr] = useState(true),
    [dark, setDark] = useState(false),
    [slide, setSlide] = useState(0),
    [notes, setNotes] = useState(false),
    [full, setFull] = useState(false);
  const [maze, setMaze] = useState(0),
    [tree, setTree] = useState(-1),
    [roles, setRoles] = useState(0),
    [packet, setPacket] = useState(0),
    [tasks, setTasks] = useState(0),
    [fold, setFold] = useState(0),
    [chartReveal, setChartReveal] = useState(-1),
    [limits, setLimits] = useState(0);
  const current = stages[slide];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("button,input,textarea,select"))
        return;
      if (["ArrowRight", "ArrowLeft", " "].includes(e.key)) resetInteractive();
      if (e.key === "ArrowRight") setSlide((s) => Math.min(7, s + 1));
      if (e.key === "ArrowLeft") setSlide((s) => Math.max(0, s - 1));
      if (e.key.toLowerCase() === "n") setNotes((n) => !n);
      if (e.key === " ") {
        e.preventDefault();
        setSlide((s) => Math.min(7, s + 1));
      }
    };
    const fs = () => setFull(!!document.fullscreenElement);
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", fs);
    };
  }, []);
  const resetInteractive = () => {
    setMaze(0);
    setTree(-1);
    setRoles(0);
    setPacket(0);
    setTasks(0);
    setFold(0);
    setChartReveal(-1);
    setLimits(0);
  };
  const changeSlide = (n: number) => {
    setSlide(n);
    resetInteractive();
  };
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setFull(false);
    }
  };
  return (
    <div
      className="deck"
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
      data-theme={dark ? "dark" : "light"}
    >
      <header className="deck-top">
        <a className="deck-brand" href="/" dir="ltr">
          ml<span> / </span>selector
        </a>
        <div className="deck-context">
          {tx(
            ar,
            "DEFENSIBLE METHODS · MACHINE LEARNING",
            "منهجية قابلة للتبرير · تعلم آلي",
          )}
        </div>
        <div className="deck-controls">
          <button onClick={() => setAr(false)} aria-pressed={!ar}>
            EN
          </button>
          <button onClick={() => setAr(true)} aria-pressed={ar}>
            AR
          </button>
          <button aria-label="Toggle theme" onClick={() => setDark((d) => !d)}>
            {dark ? tx(ar, "Light", "فاتح") : tx(ar, "Dark", "داكن")}
          </button>
          <button onClick={() => setNotes((n) => !n)} aria-pressed={notes}>
            {tx(ar, "Notes", "ملاحظات")}
          </button>
          <button onClick={fullscreen} aria-label="Toggle fullscreen">
            {full ? "↙" : "⛶"}
          </button>
        </div>
      </header>
      <main className="slide-shell">
        <div className="slide-meta">
          <bdi dir="ltr">{String(slide + 1).padStart(2, "0")} / 08</bdi>
          <span>
            {tx(
              ar,
              "Click the visual to reveal the next step",
              "انقر داخل الرسم لفتح الخطوة التالية",
            )}
          </span>
        </div>
        <section className="slide-heading">
          <p className="eyebrow">
            {tx(
              ar,
              "ACADEMIC PRESENTATION · STAGE A WORKFLOW",
              "العرض الأكاديمي · مسار المرحلة A",
            )}
          </p>
          <h1>{ar ? current.ar : current.en}</h1>
        </section>
        <div className="slide-visual">
          {slide === 0 && <Maze ar={ar} step={maze} setStep={setMaze} />}{" "}
          {slide === 1 && (
            <StakeholderTree ar={ar} open={tree} setOpen={setTree} />
          )}{" "}
          {slide === 2 && <Roles ar={ar} reveal={roles} setReveal={setRoles} />}{" "}
          {slide === 3 && (
            <DataFlow ar={ar} packet={packet} setPacket={setPacket} />
          )}{" "}
          {slide === 4 && <TaskTree ar={ar} open={tasks} setOpen={setTasks} />}{" "}
          {slide === 5 && <Holdout ar={ar} fold={fold} setFold={setFold} />}{" "}
          {slide === 6 && (
            <Chart ar={ar} reveal={chartReveal} setReveal={setChartReveal} />
          )}{" "}
          {slide === 7 && (
            <Limits ar={ar} reveal={limits} setReveal={setLimits} />
          )}
        </div>
        <div className="slide-footer-line">
          <span>
            {tx(
              ar,
              "Visual evidence · few words · spoken explanation",
              "دليل مرئي · كلمات قليلة · شرح شفهي",
            )}
          </span>
          <span>
            <L>{slide === 6 ? "TP2 case study" : "Stage A"}</L>
          </span>
        </div>
      </main>
      <SpeakerNotes
        ar={ar}
        note={ar ? current.noteAr : current.noteEn}
        visible={notes}
      />
      <footer className="deck-footer">
        <div className="slide-navigation">
          <button
            aria-label="Previous slide"
            disabled={slide === 0}
            onClick={() => changeSlide(slide - 1)}
          >
            ←
          </button>
          <bdi dir="ltr">{String(slide + 1).padStart(2, "0")} / 08</bdi>
          <button
            aria-label="Next slide"
            disabled={slide === 7}
            onClick={() => changeSlide(slide + 1)}
          >
            →
          </button>
        </div>
        <span>
          {tx(ar, "← → navigate · N notes", "← → للتنقل · N للملاحظات")}
        </span>
      </footer>
    </div>
  );
}
