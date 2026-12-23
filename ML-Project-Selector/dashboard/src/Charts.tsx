import type { Language } from "./api";
import { t } from "./i18n";

const CLUSTER_COLORS = [
  "#4C72B0", "#DD8452", "#55A868", "#C44E52", "#8172B3",
  "#937860", "#DA8BC3", "#8C8C8C", "#CCB974", "#64B5CD",
];

function niceDomain(values: number[]): [number, number] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return [0, 1];
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  return [min - span * 0.05, max + span * 0.05];
}

function fmt(v: number, digits = 3): string {
  return Number.isFinite(v) ? v.toFixed(digits) : "—";
}

export function ConfusionMatrixChart({
  classes,
  matrix,
  language = "en",
}: {
  classes: string[];
  matrix: number[][];
  language?: Language;
}) {
  const maxVal = Math.max(1, ...matrix.flat());
  return (
    <div className="cm-wrap">
      <table className="cm-table">
        <thead>
          <tr>
            <th className="cm-corner">{t(language, "actual")} ↓ / {t(language, "predicted")} →</th>
            {classes.map((c) => (
              <th key={c} scope="col">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, i) => (
            <tr key={classes[i] ?? i}>
              <th scope="row">{classes[i] ?? i}</th>
              {row.map((value, j) => {
                const alpha = Math.min(1, Math.max(0.08, value / maxVal));
                return (
                  <td
                    key={`${i}-${j}`}
                    style={{
                      backgroundColor: `color-mix(in srgb, var(--chart-blue) ${Math.round(alpha * 100)}%, var(--surface))`,
                      color: "var(--ink)",
                    }}
                  >
                    {value}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ScatterChart({
  points,
  kind,
  language,
}: {
  points: Array<Record<string, number>>;
  kind: "predicted_vs_actual" | "pca_clusters";
  language: Language;
}) {
  const W = 640;
  const H = 400;
  const PAD = 54;
  const isRegression = kind === "predicted_vs_actual";
  const oneDimensional = !isRegression && points.every((p) => p.y === undefined);

  const raw = points.map((p) =>
    isRegression
      ? { x: Number(p.actual), y: Number(p.predicted), cluster: undefined as number | undefined }
      : { x: Number(p.x), y: oneDimensional ? 0 : Number(p.y), cluster: Number(p.cluster) },
  );
  if (raw.length === 0) return <div className="empty">—</div>;

  const [xMin, xMax] = isRegression
    ? niceDomain([...raw.map((p) => p.x), ...raw.map((p) => p.y)])
    : niceDomain(raw.map((p) => p.x));
  const [yMin, yMax] = isRegression
    ? niceDomain([...raw.map((p) => p.x), ...raw.map((p) => p.y)])
    : niceDomain(raw.map((p) => p.y));

  const sx = (v: number) => PAD + ((v - xMin) / (xMax - xMin || 1)) * (W - PAD - 18);
  const sy = (v: number) => H - PAD - ((v - yMin) / (yMax - yMin || 1)) * (H - PAD - 18);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f);
  const clusters = Array.from(
    new Set(raw.map((p) => p.cluster).filter((c): c is number => c !== undefined)),
  ).sort((a, b) => a - b);

  return (
    <div className="scatter-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={kind}>
        <rect x={PAD} y={18} width={W - PAD - 18} height={H - PAD - 18} className="plot-bg" />
        {ticks.map((f) => {
          const xv = xMin + (xMax - xMin) * f;
          const yv = yMin + (yMax - yMin) * f;
          return (
            <g key={f}>
              <line x1={sx(xv)} y1={18} x2={sx(xv)} y2={H - PAD} className="grid-line" />
              <line x1={PAD} y1={sy(yv)} x2={W - 18} y2={sy(yv)} className="grid-line" />
              <text x={sx(xv)} y={H - PAD + 20} textAnchor="middle" className="tick">
                {fmt(xv, 1)}
              </text>
              <text x={PAD - 8} y={sy(yv) + 4} textAnchor="end" className="tick">
                {fmt(yv, 1)}
              </text>
            </g>
          );
        })}
        {isRegression && (
          <line x1={sx(xMin)} y1={sy(yMin)} x2={sx(xMax)} y2={sy(yMax)} className="diagonal" />
        )}
        {raw.map((p, i) => {
          const color = isRegression
            ? "#4C72B0"
            : p.cluster === -1
              ? "#9aa0a6"
              : CLUSTER_COLORS[(p.cluster ?? 0) % CLUSTER_COLORS.length];
          return (
            <circle
              key={i}
              cx={sx(p.x)}
              cy={sy(p.y)}
              r={isRegression ? 3.2 : 3.6}
              fill={color}
              fillOpacity={0.72}
              stroke="#fff"
              strokeWidth={0.5}
            />
          );
        })}
        <text x={(PAD + W - 18) / 2} y={H - 12} textAnchor="middle" className="axis-label">
          {isRegression ? t(language, "actual") : `${t(language, "pcaComponent")} 1`}
        </text>
        {!oneDimensional && <text
          x={14}
          y={(H - PAD + 18) / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${(H - PAD + 18) / 2})`}
          className="axis-label"
        >
          {isRegression ? t(language, "predicted") : `${t(language, "pcaComponent")} 2`}
        </text>}
      </svg>
      {!isRegression && clusters.length > 0 && (
        <div className="cluster-legend">
          {clusters.map((c) => (
            <span key={c} className="legend-item">
              <i
                style={{
                  background:
                    c === -1
                      ? "#9aa0a6"
                      : CLUSTER_COLORS[((c % CLUSTER_COLORS.length) + CLUSTER_COLORS.length) % CLUSTER_COLORS.length],
                }}
              />
              {c === -1 ? t(language, "noise") : `${t(language, "cluster")} ${c}`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function heatColor(v: number | null, diverging: boolean): string {
  if (v === null || !Number.isFinite(v)) return "var(--surface)";
  if (diverging) {
    const clamped = Math.max(-1, Math.min(1, v));
    const a = Math.max(0.05, Math.abs(clamped));
    return `color-mix(in srgb, ${clamped >= 0 ? "var(--chart-orange)" : "var(--chart-blue)"} ${Math.round(a * 100)}%, var(--surface))`;
  }
  const clamped = Math.max(0, Math.min(1, v));
  return `color-mix(in srgb, var(--chart-blue) ${Math.round(Math.max(0.05, clamped) * 100)}%, var(--surface))`;
}

export function Heatmap({
  labels,
  values,
  diverging,
  ariaLabel,
}: {
  labels: string[];
  values: Array<Array<number | null>>;
  diverging: boolean;
  ariaLabel: string;
}) {
  if (!labels.length || !values.length) return <div className="empty">—</div>;
  return (
    <div className="heatmap-wrap">
      <table className="heatmap-table" aria-label={ariaLabel}>
        <thead>
          <tr>
            <th className="heatmap-corner" />
            {labels.map((l) => (
              <th key={l} title={l} scope="col">{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {values.map((row, i) => (
            <tr key={labels[i] ?? i}>
              <th scope="row" title={labels[i]}>{labels[i]}</th>
              {row.map((v, j) => (
                <td
                  key={`${i}-${j}`}
                  title={`${labels[i]} × ${labels[j]}: ${v === null ? "—" : v.toFixed(3)}`}
                  style={{
                    backgroundColor: heatColor(v, diverging),
                    color: "var(--ink)",
                  }}
                >
                  {v === null ? "" : v.toFixed(2)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RocChart({
  roc,
  language,
}: {
  roc: { auc: number; fpr: number[]; tpr: number[]; classes?: string[] };
  language: Language;
}) {
  const W = 460;
  const H = 360;
  const PAD = 48;
  const sx = (v: number) => PAD + v * (W - PAD - 20);
  const sy = (v: number) => H - PAD - v * (H - PAD - 20);
  const path = roc.fpr
    .map((f, i) => `${i === 0 ? "M" : "L"} ${sx(f).toFixed(1)} ${sy(roc.tpr[i]).toFixed(1)}`)
    .join(" ");
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(language, "chartRoc")}>
        <rect x={PAD} y={20} width={W - PAD - 20} height={H - PAD - 20} className="plot-bg" />
        <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} className="diagonal dashed" />
        <path d={path} className="roc-curve" />
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <text x={sx(v)} y={H - PAD + 18} textAnchor="middle" className="tick">{v}</text>
            <text x={PAD - 8} y={sy(v) + 4} textAnchor="end" className="tick">{v}</text>
          </g>
        ))}
        <text x={(PAD + W - 20) / 2} y={H - 10} textAnchor="middle" className="axis-label">{t(language, "fpr")}</text>
        <text
          x={14}
          y={(20 + H - PAD) / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${(20 + H - PAD) / 2})`}
          className="axis-label"
        >{t(language, "tpr")}</text>
      </svg>
      <p className="muted small">ROC-AUC = {roc.auc.toFixed(4)}</p>
    </div>
  );
}

export function ResidualChart({
  points,
  language,
}: {
  points: Array<{ predicted: number; residual: number }>;
  language: Language;
}) {
  if (points.length === 0) return <div className="empty">—</div>;
  const W = 640;
  const H = 360;
  const PAD = 54;
  const [xMin, xMax] = niceDomain(points.map((p) => p.predicted));
  const [yMin, yMax] = niceDomain(points.map((p) => p.residual));
  const sx = (v: number) => PAD + ((v - xMin) / (xMax - xMin || 1)) * (W - PAD - 18);
  const sy = (v: number) => H - PAD - ((v - yMin) / (yMax - yMin || 1)) * (H - PAD - 18);
  return (
    <div className="scatter-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(language, "chartResiduals")}>
        <rect x={PAD} y={18} width={W - PAD - 18} height={H - PAD - 18} className="plot-bg" />
        <line x1={PAD} y1={sy(0)} x2={W - 18} y2={sy(0)} className="diagonal" />
        {points.map((p, i) => (
          <circle key={i} cx={sx(p.predicted)} cy={sy(p.residual)} r={3} fill="var(--chart-blue)" fillOpacity={0.7} />
        ))}
        {[xMin, (xMin + xMax) / 2, xMax].map((v) => (
          <text key={`x${v}`} x={sx(v)} y={H - PAD + 18} textAnchor="middle" className="tick">{fmt(v, 2)}</text>
        ))}
        {[yMin, 0, yMax].map((v) => (
          <text key={`y${v}`} x={PAD - 8} y={sy(v) + 4} textAnchor="end" className="tick">{fmt(v, 2)}</text>
        ))}
        <text x={(PAD + W - 18) / 2} y={H - 12} textAnchor="middle" className="axis-label">{t(language, "predicted")}</text>
        <text
          x={14}
          y={(18 + H - PAD) / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${(18 + H - PAD) / 2})`}
          className="axis-label"
        >{t(language, "residual")}</text>
      </svg>
    </div>
  );
}

export function FeatureImportanceChart({
  items,
}: {
  items: Array<{ feature: string; importance: number; std: number }>;
}) {
  if (!items.length) return null;
  const maxAbs = Math.max(0.0001, ...items.map((i) => Math.abs(i.importance)));
  return (
    <div className="importance-list">
      {items.map((it) => {
        const width = Math.max(2, (Math.abs(it.importance) / maxAbs) * 100);
        return (
          <div className="importance-row" key={it.feature}>
            <span className="importance-label" title={it.feature}>{it.feature}</span>
            <div className="importance-track">
              <div
                className={`importance-bar ${it.importance < 0 ? "negative" : ""}`}
                style={{ width: `${width}%` }}
              />
            </div>
            <span className="importance-value">{it.importance.toFixed(4)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ClusterSweepChart({
  sweep,
  language,
}: {
  sweep: Array<{ k: number; inertia: number; silhouette: number }>;
  language: Language;
}) {
  if (!sweep.length) return null;
  const maxSil = Math.max(0.0001, ...sweep.map((s) => s.silhouette));
  const W = 560;
  const H = 280;
  const PAD = 46;
  const bw = (W - PAD - 20) / sweep.length;
  const maxInertia = Math.max(1, ...sweep.map((s) => s.inertia));
  const points = sweep.map((s, i) => {
    const x = PAD + bw * i + bw / 2;
    const y = H - PAD - (s.inertia / maxInertia) * (H - PAD - 30);
    return `${x},${y}`;
  }).join(" ");
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(language, "chartSweep")}>
        {sweep.map((s, i) => {
          const h = (s.silhouette / maxSil) * (H - PAD - 30);
          return (
            <g key={s.k}>
              <rect
                x={PAD + bw * i + bw * 0.18}
                y={H - PAD - h}
                width={bw * 0.64}
                height={h}
                fill="var(--chart-blue)"
                fillOpacity={0.55}
              />
              <text x={PAD + bw * i + bw / 2} y={H - PAD + 16} textAnchor="middle" className="tick">
                {s.k}
              </text>
            </g>
          );
        })}
        <polyline points={points} fill="none" stroke="var(--chart-orange)" strokeWidth={2} />
        {[0, maxSil].map((v) => (
          <text key={v} x={PAD - 8} y={H - PAD - (v / maxSil) * (H - PAD - 30) + 4} textAnchor="end" className="tick">
            {v.toFixed(2)}
          </text>
        ))}
        <text x={(PAD + W - 20) / 2} y={H - 8} textAnchor="middle" className="axis-label">{t(language, "kAxis")}</text>
        <text x={10} y={18} className="axis-label">{t(language, "silhouetteBars")} · {t(language, "inertia")}</text>
      </svg>
    </div>
  );
}
