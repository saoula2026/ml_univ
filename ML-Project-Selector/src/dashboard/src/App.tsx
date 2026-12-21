import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiPath, request } from "./request";
import {
  AppError,
  errorMessage,
  classifyError,
  validationField,
} from "./errors";
import { Feedback, FieldError, type Notice } from "./Feedback";

type Profile = {
  n_samples: number;
  n_features: number;
  missing_rate: number;
  duplicate_rows: number;
  warnings: string[];
};
type Job = {
  job_id: string;
  filename: string;
  task: string;
  status: string;
  models: string[];
  eligible_models: string[];
  progress: { completed: number; total: number };
  error: string | null;
  profile: Profile;
};
type RecordRow = {
  experiment_id: string;
  rank: number | null;
  model: { label: string };
  status: string;
  primary_score?: number;
  cv_primary?: { mean: number; std: number };
  metrics_holdout?: Record<string, number>;
  error?: string;
  tied_with_best?: boolean;
};
type Results = { records: RecordRow[]; dataset: { fingerprint: string } };
type Decision<T> = { value: T; confidence: string; reason: string };
type Decisions = {
  task: Decision<string>;
  target: Decision<string | null>;
  exclude_columns: Decision<string[]>;
  clarifying_question: string | null;
  leakage_notice: string;
  rows: number;
  columns: string[];
};
const number = (v: number | undefined) => (v == null ? "—" : v.toFixed(4));

export default function App() {
  const [ar, setAr] = useState(true),
    [dark, setDark] = useState(false);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [job, setJob] = useState<Job | null>(null),
    [results, setResults] = useState<Results | null>(null);
  const [plots, setPlots] = useState<{ name: string; url: string }[]>([]);
  const [notice, setNotice] = useState<Notice>(null),
    [inlineError, setInlineError] = useState<"file" | "target" | undefined>(),
    [inlineMessage, setInlineMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [decisions, setDecisions] = useState<Decisions | null>(null),
    [targetChoice, setTargetChoice] = useState("");
  const [filename, setFilename] = useState("");
  const fileRef = useRef<HTMLInputElement>(null),
    revision = useRef(0),
    starting = useRef(false);
  function clearNotice() {
    setNotice(null);
  }
  function setLanguage(arabic: boolean) {
    setAr(arabic);
    if (notice)
      setNotice({
        ...notice,
        message: errorMessage(new AppError("unknown"), arabic),
      });
  }
  function showError(e: unknown, field?: "file" | "target") {
    const safe = classifyError(e);
    const target = field ?? validationField(safe);
    setInlineError(target);
    setInlineMessage(target ? errorMessage(safe, ar) : "");
    setNotice({ id: Date.now(), message: errorMessage(safe, ar) });
  }
  function reset() {
    revision.current++;
    setDecisions(null);
    setJob(null);
    setResults(null);
    setPlots([]);
    clearNotice();
    setInlineError(undefined);
    setInlineMessage("");
    setFilename(fileRef.current?.files?.[0]?.name ?? "");
  }
  useEffect(() => {
    if (!job || !["running", "queued"].includes(job.status)) return;
    let ignore = false,
      pending = false;
    const timer = setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const j = await request<Job>(`/api/jobs/${job.job_id}`);
        if (!ignore) {
          setJob(j);
          clearNotice();
        }
      } catch (e) {
        if (!ignore) {
          const safe = classifyError(e);
          if (safe.code === "notFound") {
            setJob(null);
            showError(new AppError("staleJob"));
          } else setNotice({ id: Date.now(), message: errorMessage(safe, ar) });
        }
      } finally {
        pending = false;
      }
    }, 1000);
    return () => {
      ignore = true;
      clearInterval(timer);
    };
  }, [job?.job_id, job?.status]);
  useEffect(() => {
    if (job?.status !== "succeeded") return;
    let ignore = false;
    request<Results>(`/api/jobs/${job.job_id}/results`)
      .then((r) => {
        if (!ignore) setResults(r);
      })
      .catch((e) => {
        if (!ignore) showError(e);
      });
    request<{ plots: { name: string; url: string }[] }>(
      `/api/jobs/${job.job_id}/plots`,
    )
      .then((p) => {
        if (!ignore) setPlots(p.plots);
      })
      .catch((e) => {
        if (!ignore) console.error("Plot list request failed", e);
      });
    return () => {
      ignore = true;
    };
  }, [job?.job_id, job?.status]);
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    reset();
    setBusy(true);
    const version = revision.current;
    setTargetChoice("");
    const file = fileRef.current?.files?.[0];
    try {
      if (!file) throw new AppError("fileMissing", "file");
      if (!file.name.toLowerCase().endsWith(".csv"))
        throw new AppError("fileType", "file");
      const data = new FormData();
      data.set("file", file);
      const d = await request<Decisions>("/api/inspect-csv", {
        method: "POST",
        body: data,
      });
      if (version === revision.current) setDecisions(d);
    } catch (e) {
      if (version === revision.current) showError(e);
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    const file = fileRef.current?.files?.[0];
    if (!file || !decisions || starting.current || job) return;
    starting.current = true;
    setBusy(true);
    clearNotice();
    const version = revision.current;
    try {
      const data = new FormData();
      data.set("file", file);
      data.set("task", decisions.task.value);
      if (decisions.target.value && decisions.task.value !== "clustering")
        data.set("target", decisions.target.value);
      data.set("exclude_columns", decisions.exclude_columns.value.join(","));
      const created = await request<Job>("/api/jobs", {
        method: "POST",
        body: data,
      });
      if (version === revision.current) setJob(created);
      try {
        const running = await request<Job>(
          `/api/jobs/${created.job_id}/start`,
          { method: "POST" },
        );
        if (version === revision.current) setJob(running);
      } catch (startError) {
        try {
          const latest = await request<Job>(`/api/jobs/${created.job_id}`);
          if (version === revision.current) setJob(latest);
          if (latest.status === "ready") showError(startError);
        } catch (refreshError) {
          if (version === revision.current) showError(refreshError);
        }
      }
    } catch (e) {
      if (version === revision.current) showError(e);
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }
  async function startExisting() {
    if (!job || starting.current) return;
    starting.current = true;
    setBusy(true);
    try {
      setJob(
        await request<Job>(`/api/jobs/${job.job_id}/start`, { method: "POST" }),
      );
    } catch (e) {
      try {
        const latest = await request<Job>(`/api/jobs/${job.job_id}`);
        setJob(latest);
        if (latest.status === "ready") showError(e);
      } catch (refreshError) {
        showError(refreshError);
      }
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }
  const stage = results ? 3 : job ? 2 : decisions ? 1 : 0;
  const activeTask = job?.task ?? decisions?.task.value;
  const running = !!job && ["running", "queued"].includes(job.status);
  const steps = [
    t("Dataset", "البيانات"),
    t("Review", "المراجعة"),
    t("Benchmark", "التجربة"),
    t("Evidence", "الأدلة"),
  ];
  return (
    <div
      className="workspace"
      dir={ar ? "rtl" : "ltr"}
      data-theme={dark ? "dark" : "light"}
    >
      <aside>
        <a className="brand" href="/" dir="ltr">
          ml<span> / </span>selector
        </a>
        <p className="eyebrow">STAGE A · COURSE WORKSPACE</p>
        <h2>{t("Evidence before a recommendation.", "الأدلة قبل التوصية.")}</h2>
        <nav aria-label={t("Workflow", "مراحل العمل")}>
          {steps.map((s, i) => (
            <div
              key={i}
              className={stage === i ? "active" : ""}
              aria-current={stage === i ? "step" : undefined}
            >
              <span>0{i + 1}</span>
              {s}
              <b>{i < stage ? "✓" : ""}</b>
            </div>
          ))}
        </nav>
        <div className="aside-bottom">
          <span className="status-dot" />
          {t("Local experiment engine", "محرك تجارب محلي")}
          <p>
            {t(
              "Rules suggest. CV selects. Holdout confirms.",
              "القواعد تقترح. CV يختار. Holdout يؤكد.",
            )}
          </p>
          <small>
            {t(
              "Not a trained meta-selector",
              "ليس محدداً متعلّماً للخوارزميات",
            )}
          </small>
        </div>
      </aside>
      <main>
        <header>
          <div className="breadcrumb">
            {t("Research console", "وحدة التجارب")} <span>/</span>{" "}
            {steps[stage]}
          </div>
          <div className="controls">
            <button onClick={() => setLanguage(false)} aria-pressed={!ar}>
              EN
            </button>
            <button onClick={() => setLanguage(true)} aria-pressed={ar}>
              AR
            </button>
            <button aria-label="Toggle theme" onClick={() => setDark(!dark)}>
              {dark ? t("Light", "فاتح") : t("Dark", "داكن")}
            </button>
          </div>
        </header>
        <section className="intro">
          <div>
            <p className="eyebrow">GOVERNED MACHINE LEARNING</p>
            <h1>
              {t(
                "From a CSV to defensible evidence.",
                "من ملف CSV إلى أدلة قابلة للتفسير.",
              )}
            </h1>
            <p>
              {t(
                "Inspect the data, review the assumptions, then compare course algorithms under one protected protocol.",
                "افحص البيانات، راجع الافتراضات، ثم قارن خوارزميات المقرر ضمن بروتوكول يحمي مجموعة الاختبار.",
              )}
            </p>
          </div>
          <span className="badge">
            {t(
              "RULES-BASED · NOT META-LEARNING",
              "قواعد شفافة · لا تعلّم وصفي",
            )}
          </span>
        </section>
        <div className="pipeline-strip">
          {steps.map((s, i) => (
            <div key={i} className={stage === i ? "current" : ""}>
              <span>0{i + 1}</span>
              <strong>{s}</strong>
            </div>
          ))}
        </div>
        <Feedback
          notice={notice}
          onDismiss={clearNotice}
          retryLabel={t("Retry", "إعادة المحاولة")}
          onRetry={
            job && running
              ? () =>
                  request<Job>(`/api/jobs/${job.job_id}`)
                    .then(setJob)
                    .catch(showError)
              : undefined
          }
        />
        <div className="columns">
          <section className="panel">
            <div className="section-title">
              <span>01</span>
              <h2>{t("Dataset input", "إدخال البيانات")}</h2>
              <span className="badge">CSV</span>
            </div>
            <form onSubmit={upload}>
              <label className="upload">
                <strong>
                  {filename || t("Choose your dataset", "اختر ملف البيانات")}
                </strong>
                <span>
                  {t(
                    "UTF-8 CSV · automatic schema inspection",
                    "CSV بترميز UTF-8 · فحص تلقائي للأعمدة",
                  )}
                </span>
                <input
                  ref={fileRef}
                  name="file"
                  type="file"
                  accept=".csv,text/csv"
                  disabled={busy || running}
                  onChange={reset}
                  aria-invalid={inlineError === "file"}
                  aria-describedby={
                    inlineError === "file" ? "file-error" : undefined
                  }
                />
                <FieldError
                  id="file-error"
                  message={inlineError === "file" ? inlineMessage : undefined}
                />
              </label>
              <button className="primary" disabled={busy || running}>
                {busy
                  ? t("Working…", "جارٍ التنفيذ…")
                  : t("Inspect dataset", "فحص البيانات")}
              </button>
            </form>
            {!decisions && !busy && (
              <p className="empty-note">
                {t(
                  "No dataset inspected yet. Your data stays with this local API; nothing is sent to a model provider.",
                  "لم يُفحص أي ملف بعد. تبقى البيانات مع واجهة API المحلية ولا تُرسل إلى مزوّد نماذج.",
                )}
              </p>
            )}
            {decisions && (
              <div className="decision">
                <div className="section-title">
                  <span>02</span>
                  <h2>
                    {t(
                      "Review inferred settings",
                      "مراجعة الإعدادات المستنتجة",
                    )}
                  </h2>
                </div>
                <div className="stats">
                  <div>
                    <strong>{decisions.rows}</strong>
                    {t("rows", "صفوف")}
                  </div>
                  <div>
                    <strong>{decisions.columns.length}</strong>
                    {t("columns", "أعمدة")}
                  </div>
                </div>
                {(
                  [
                    ["Task", decisions.task],
                    ["Target", decisions.target],
                    ["Excluded", decisions.exclude_columns],
                  ] as const
                ).map(([label, d]) => (
                  <div className="inference" key={label}>
                    <div>
                      <span>{label}</span>
                      <strong dir="auto">
                        {Array.isArray(d.value)
                          ? d.value.join(", ") || "—"
                          : d.value || "—"}
                      </strong>
                      <small className="badge">{d.confidence}</small>
                    </div>
                    <p dir="auto">{d.reason}</p>
                  </div>
                ))}
                <p className="warning" dir="auto">
                  {decisions.leakage_notice}
                </p>
                {decisions.clarifying_question && (
                  <label className="clarification">
                    {decisions.clarifying_question}
                    <select
                      value={targetChoice}
                      aria-invalid={inlineError === "target"}
                      aria-describedby={
                        inlineError === "target" ? "target-error" : undefined
                      }
                      onChange={(e) => {
                        setTargetChoice(e.target.value);
                        if (e.target.value) {
                          setDecisions({
                            ...decisions,
                            target: {
                              ...decisions.target,
                              value: e.target.value,
                              confidence: "user-confirmed",
                            },
                            clarifying_question: null,
                          });
                          setInlineError(undefined);
                          setInlineMessage("");
                        }
                      }}
                    >
                      <option value="" disabled>
                        {t("Choose target", "اختر المتغير الهدف")}
                      </option>
                      {decisions.columns.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <FieldError
                      id="target-error"
                      message={
                        inlineError === "target" ? inlineMessage : undefined
                      }
                    />
                  </label>
                )}
                <details>
                  <summary>
                    {t("Edit inferred settings", "تعديل الإعدادات")}
                  </summary>
                  <fieldset disabled={busy || !!job}>
                    <label>
                      {t("Task", "المهمة")}
                      <select
                        value={decisions.task.value}
                        onChange={(e) =>
                          setDecisions({
                            ...decisions,
                            task: { ...decisions.task, value: e.target.value },
                            clarifying_question:
                              e.target.value === "clustering"
                                ? null
                                : decisions.clarifying_question,
                          })
                        }
                      >
                        <option>classification</option>
                        <option>regression</option>
                        <option>clustering</option>
                      </select>
                    </label>
                    <label>
                      {t("Target", "المتغير الهدف")}
                      <select
                        disabled={decisions.task.value === "clustering"}
                        value={decisions.target.value ?? ""}
                        onChange={(e) =>
                          setDecisions({
                            ...decisions,
                            target: {
                              ...decisions.target,
                              value: e.target.value || null,
                            },
                            clarifying_question: null,
                          })
                        }
                      >
                        <option value="">—</option>
                        {decisions.columns.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t(
                        "Excluded columns (comma separated)",
                        "الأعمدة المستبعدة (مفصولة بفاصلة)",
                      )}
                      <input
                        value={decisions.exclude_columns.value.join(",")}
                        onChange={(e) =>
                          setDecisions({
                            ...decisions,
                            exclude_columns: {
                              ...decisions.exclude_columns,
                              value: e.target.value
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean),
                            },
                          })
                        }
                      />
                    </label>
                  </fieldset>
                </details>
                {!job && (
                  <button
                    className="primary"
                    disabled={busy || !!decisions.clarifying_question}
                    onClick={start}
                  >
                    {busy
                      ? t("Starting…", "جارٍ البدء…")
                      : t("Run benchmark", "تشغيل المقارنة")}
                  </button>
                )}
              </div>
            )}
          </section>
          <section className="panel protocol">
            <p className="eyebrow">EVALUATION CONTRACT</p>
            <h2>
              {t(
                "Selection and confirmation are different steps.",
                "الاختيار والتأكيد مرحلتان منفصلتان.",
              )}
            </h2>
            <div className="split-diagram" dir="ltr">
              <div>
                80%<small>TRAIN / CV</small>
              </div>
              <div>
                20%<small>HOLDOUT</small>
              </div>
            </div>
            <ol>
              <li>
                {t(
                  "Split before fitting transformations.",
                  "التقسيم قبل ملاءمة التحويلات.",
                )}
              </li>
              <li>
                {t(
                  "Fit imputation, encoding and scaling inside training folds.",
                  "ملاءمة التعويض والترميز والتقييس داخل طيات التدريب.",
                )}
              </li>
              <li>
                {t(
                  "Compare mean CV scores and variability.",
                  "مقارنة متوسط CV والتباين بين الطيات.",
                )}
              </li>
              <li>
                {t(
                  "Evaluate only the selected winner on holdout.",
                  "تقييم الفائز المحدد فقط على Holdout.",
                )}
              </li>
            </ol>
            <div className="metric-note">
              <strong>Classification</strong> Macro F1 ↑<br />
              <strong>Regression</strong> RMSE ↓<br />
              <strong>Clustering</strong>{" "}
              {t(
                "Internal evidence; no supervised holdout",
                "أدلة داخلية دون Holdout إشرافي",
              )}
            </div>
            <p className="muted">
              {t(
                "Random splits are not appropriate for all time-dependent or grouped data. Review suitability before running.",
                "التقسيم العشوائي غير مناسب لكل البيانات الزمنية أو المجمّعة. راجع ملاءمته قبل التشغيل.",
              )}
            </p>
          </section>
        </div>
        {job && (
          <section className="panel job" aria-live="polite">
            <div className="section-title">
              <span>03</span>
              <h2 dir="auto">{job.filename}</h2>
              <b className="badge">
                {(
                  {
                    ready: t("Ready", "جاهز"),
                    queued: t("Queued", "في الانتظار"),
                    running: t("Running", "قيد التنفيذ"),
                    succeeded: t("Complete", "مكتمل"),
                    failed: t("Failed", "تعذّر التنفيذ"),
                  } as Record<string, string>
                )[job.status] ?? t("Status unavailable", "الحالة غير متاحة")}
              </b>
            </div>
            <div className="stats">
              <div>
                <strong>{job.profile.n_samples}</strong>
                {t("rows", "صفوف")}
              </div>
              <div>
                <strong>{job.profile.n_features}</strong>
                {t("features", "سمات")}
              </div>
              <div>
                <strong>{(job.profile.missing_rate * 100).toFixed(2)}%</strong>
                {t("missing", "مفقود")}
              </div>
              <div>
                <strong>{job.profile.duplicate_rows}</strong>
                {t("duplicate rows", "صفوف مكررة")}
              </div>
            </div>
            {job.profile.warnings.map((w) => (
              <p key={w} className="warning" dir="auto">
                {w}
              </p>
            ))}
            {running && (
              <>
                <progress
                  max={job.progress.total || 1}
                  value={job.progress.completed}
                />
                <p>
                  {job.progress.completed} / {job.progress.total}{" "}
                  {t(
                    "models complete. Final winner confirmation follows CV selection.",
                    "نماذج مكتملة. يلي اختيار CV تأكيد الفائز.",
                  )}
                </p>
              </>
            )}
            {job.status === "ready" && (
              <div className="loading-state">
                <p>
                  {t(
                    "The job was created but did not start yet.",
                    "أُنشئت المهمة لكن لم يبدأ تشغيلها بعد.",
                  )}
                </p>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={startExisting}
                >
                  {t("Start this benchmark", "ابدأ هذه المقارنة")}
                </button>
              </div>
            )}
            <details>
              <summary>
                {t(
                  "Candidate models & profile record",
                  "النماذج وسجل خصائص البيانات",
                )}
              </summary>
              <p dir="ltr">{job.eligible_models?.join(" · ")}</p>
              <p className="muted">
                {t(
                  "Technical profile details are available in the downloaded report.",
                  "تتوفر تفاصيل الخصائص التقنية في التقرير القابل للتنزيل.",
                )}
              </p>
            </details>
            {job.error && (
              <p role="alert" className="error">
                {errorMessage(new AppError("server", undefined, job.error), ar)}
              </p>
            )}
            <p className="muted" dir="ltr">
              Job / {job.job_id}
            </p>
          </section>
        )}
        {job?.status === "succeeded" && !results && (
          <section className="panel loading-state" role="status">
            <strong>
              {t("Loading benchmark evidence…", "جارٍ تحميل أدلة المقارنة…")}
            </strong>
            <button
              type="button"
              onClick={() =>
                request<Results>(`/api/jobs/${job.job_id}/results`)
                  .then(setResults)
                  .catch(showError)
              }
            >
              {t("Retry", "إعادة المحاولة")}
            </button>
          </section>
        )}
        {results && (
          <section className="panel">
            <div className="section-title">
              <span>04</span>
              <h2>{t("Results & evidence", "النتائج والأدلة")}</h2>
              <a href={apiPath(`/api/jobs/${job!.job_id}/report`)}>
                {t("Download report", "تنزيل التقرير")} ↓
              </a>
            </div>
            <p>
              {activeTask === "clustering"
                ? t(
                    "Internal scores describe this representation, not ground-truth validity.",
                    "الدرجات الداخلية تصف هذا التمثيل ولا تثبت صحة التقسيم.",
                  )
                : t(
                    "Training CV determines rank. Only one selected winner receives holdout evaluation; close results are flagged.",
                    "يحدد CV الترتيب. يُقيّم فائز واحد فقط على Holdout مع الإشارة إلى النتائج المتقاربة.",
                  )}
            </p>
            {results.records.length === 0 ? (
              <p className="empty-note">
                {t(
                  "No result records were returned. Try a new benchmark.",
                  "لم تُعد الخدمة سجلات نتائج. جرّب مقارنة جديدة.",
                )}
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t("Rank", "الترتيب")}</th>
                      <th>{t("Algorithm", "الخوارزمية")}</th>
                      <th>CV mean ± std</th>
                      <th>
                        {activeTask === "clustering"
                          ? "Internal silhouette"
                          : "Final holdout"}
                      </th>
                      <th>{t("Status", "الحالة")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...results.records]
                      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
                      .map((r) => (
                        <tr
                          key={r.experiment_id}
                          className={r.metrics_holdout ? "winner" : ""}
                        >
                          <td>{r.rank ?? "—"}</td>
                          <td>
                            {r.model.label}
                            {r.tied_with_best && <small> · near-tie</small>}
                          </td>
                          <td dir="ltr">
                            {r.cv_primary
                              ? `${number(r.cv_primary.mean)} ± ${number(r.cv_primary.std)}`
                              : "N/A · clustering"}
                          </td>
                          <td>
                            {r.metrics_holdout
                              ? number(r.primary_score)
                              : activeTask === "clustering"
                                ? number(r.primary_score)
                                : t("Not evaluated", "لم يُقيّم")}
                          </td>
                          <td>
                            {r.status === "failed"
                              ? t("Not completed", "لم تكتمل")
                              : t("Complete", "مكتمل")}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="plot-grid">
              {plots.map((p) => (
                <figure key={p.url}>
                  <img
                    src={apiPath(p.url)}
                    alt={
                      p.name.replace(".png", "") +
                      " plot computed from uploaded data"
                    }
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      setNotice({
                        id: Date.now(),
                        message: t(
                          "A plot could not be loaded. The results remain available; download the report to continue.",
                          "تعذّر تحميل أحد الرسوم. لا تزال النتائج متاحة؛ نزّل التقرير للمتابعة.",
                        ),
                      });
                    }}
                  />
                  <figcaption dir="ltr">{p.name}</figcaption>
                </figure>
              ))}
            </div>
            <details>
              <summary>
                {t(
                  "Technical reproducibility details",
                  "تفاصيل قابلية إعادة الإنتاج",
                )}
              </summary>
              <p>
                {t("Dataset fingerprint", "بصمة مجموعة البيانات")}:{" "}
                <bdi dir="ltr">{results.dataset.fingerprint}</bdi>
              </p>
            </details>
          </section>
        )}
        <footer>
          SAOULA YOUCEF ABDERRAZAK{" "}
          <span>Master 1 · Artificial Intelligence · Tissemsilt</span>
        </footer>
      </main>
    </div>
  );
}
