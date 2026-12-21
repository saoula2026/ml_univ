import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid,
} from "recharts";

export interface ChartPoint {
  name: string;
  value: number;
  rank: number;
}

interface Props {
  chartData: ChartPoint[];
  task: string;
  primaryMetric: string;
  fmt: (v: unknown, digits?: number) => string;
}

/** Lazily loaded (React.lazy) so Recharts stays out of the initial bundle. */
export default function LeaderboardChart({ chartData, task, primaryMetric, fmt }: Props) {
  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={chartData} margin={{ left: 8, right: 16, top: 8, bottom: 64 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#26324a" />
        <XAxis
          dataKey="name"
          tick={{ fill: "#9fb3c8", fontSize: 11 }}
          angle={-28}
          textAnchor="end"
          interval={0}
        />
        <YAxis
          tick={{ fill: "#9fb3c8", fontSize: 11 }}
          domain={task === "regression" ? ["dataMin", "auto"] : [0, "auto"]}
        />
        <Tooltip
          contentStyle={{
            background: "#0d1626",
            border: "1px solid #26324a",
            color: "#e6eef8",
          }}
          formatter={(v) => [fmt(v), primaryMetric]}
        />
        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
          {chartData.map((d) => (
            <Cell
              key={d.name}
              fill={d.rank === 0 ? "#38bdf8" : d.rank < 3 ? "#818cf8" : "#3b4a63"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
