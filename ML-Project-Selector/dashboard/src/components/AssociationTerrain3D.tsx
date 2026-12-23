import { useMemo, useState } from "react";
import type { MatrixPayload } from "../api";

interface Bar { key: string; featureA: string; featureB: string; value: number; x: number; y: number; height: number; }

export default function AssociationTerrain3D({ matrix, onValue }: {
  matrix: MatrixPayload; onValue: (value: string) => void; onContextLost: () => void;
}) {
  const [angle, setAngle] = useState(0);
  const bars = useMemo(() => {
    const size = Math.min(8, matrix.labels.length);
    const result: Bar[] = [];
    matrix.values.forEach((row, i) => row.forEach((raw, j) => {
      if (i >= j || raw == null || !Number.isFinite(raw)) return;
      const value = Math.max(0, Math.min(1, raw));
      const theta = angle * Math.PI / 180;
      const ax = j - (matrix.labels.length - 1) / 2;
      const az = i - (matrix.labels.length - 1) / 2;
      const x = ax * Math.cos(theta) - az * Math.sin(theta);
      const z = ax * Math.sin(theta) + az * Math.cos(theta);
      const scale = 180 / Math.max(3, matrix.labels.length);
      result.push({ key: `${i}-${j}`, featureA: matrix.labels[i], featureB: matrix.labels[j], value, x: 210 + (x - z) * scale, y: 158 + (x + z) * scale * .43, height: 14 + value * 100 });
    }));
    return result.sort((a, b) => a.y - b.y);
  }, [matrix, angle]);
  const size = Math.min(8, matrix.labels.length);
  const scale = 180 / Math.max(3, matrix.labels.length);
  const plane = useMemo(() => {
    const theta = angle * Math.PI / 180;
    const rotate = (x: number, z: number) => {
      const rx = x * Math.cos(theta) - z * Math.sin(theta);
      const rz = x * Math.sin(theta) + z * Math.cos(theta);
      return [210 + (rx - rz) * scale, 158 + (rx + rz) * scale * .43];
    };
    const h = (size - 1) / 2;
    return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => rotate(x, z).join(",")).join(" ");
  }, [angle, scale, size]);

  return <div className="terrain-visual">
    <svg viewBox="0 0 420 290" role="group" aria-label="Discrete 3D mutual-information terrain. Use Tab to inspect each feature pair; use the rotation control to change the viewpoint.">
      <polygon points={plane} fill="var(--surface)" stroke="var(--line)" />
      {bars.map(bar => {
        const width = Math.min(15, 108 / Math.max(1, matrix.labels.length));
        const top = bar.y - bar.height;
        const color = `hsl(${186 - bar.value * 145} 54% ${48 + bar.value * 8}%)`;
        return <g key={bar.key} role="button" tabIndex={0} aria-label={`${bar.featureA} by ${bar.featureB}: ${bar.value.toFixed(3)}`} onFocus={() => onValue(`${bar.featureA} × ${bar.featureB}: ${bar.value.toFixed(3)}`)} onMouseEnter={() => onValue(`${bar.featureA} × ${bar.featureB}: ${bar.value.toFixed(3)}`)}>
          <polygon points={`${bar.x},${top} ${bar.x + width},${top - width * .25} ${bar.x + width * 1.4},${top + width * .2} ${bar.x + width * .4},${top + width * .45}`} fill={color} stroke="var(--panel)" strokeWidth=".6" />
          <polygon points={`${bar.x + width * .4},${top + width * .45} ${bar.x + width * 1.4},${top + width * .2} ${bar.x + width * 1.4},${bar.y + width * .2} ${bar.x + width * .4},${bar.y + width * .45}`} fill={color} opacity=".65" />
          <polygon points={`${bar.x},${top} ${bar.x + width * .4},${top + width * .45} ${bar.x + width * .4},${bar.y + width * .45} ${bar.x},${bar.y}`} fill={color} opacity=".82" />
        </g>;
      })}
    </svg>
    <label className="terrain-rotation">Rotate viewpoint <input aria-label="Rotate viewpoint" type="range" min="-60" max="60" step="5" value={angle} onChange={event => setAngle(Number(event.target.value))} /></label>
  </div>;
}
