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
}: {
  classes: string[];
  matrix: number[][];
}) {
  const maxVal = Math.max(1, ...matrix.flat());
  return (
    <div className="cm-wrap">
      <table className="cm-table">
        <thead>
          <tr>
            <th className="cm-corner">actual ↓ / pred →</th>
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
                      backgroundColor: `rgba(76, 114, 176, ${alpha})`,
                      color: alpha > 0.55 ? "#fff" : "inherit",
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

  const raw = points.map((p) =>
    isRegression
      ? { x: Number(p.actual), y: Number(p.predicted), cluster: undefined as number | undefined }
      : { x: Number(p.x), y: Number(p.y), cluster: Number(p.cluster) },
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
          <line
            x1={sx(xMin)}
            y1={sy(yMin)}
            x2={sx(xMax)}
            y2={sy(yMax)}
            className="diagonal"
          />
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
          {isRegression ? t(language, "actual") : "PC1"}
        </text>
        <text
          x={14}
          y={(H - PAD + 18) / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${(H - PAD + 18) / 2})`}
          className="axis-label"
        >
          {isRegression ? t(language, "predicted") : "PC2"}
        </text>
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
              {c === -1 ? "noise" : `${t(language, "cluster")} ${c}`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
