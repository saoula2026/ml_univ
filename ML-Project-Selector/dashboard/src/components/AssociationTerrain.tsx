import { lazy, Suspense, useEffect, useState } from "react";
import type { Language, MatrixPayload } from "../api";
import { t } from "../i18n";
import { is3dEligible } from "../theme";

const AssociationTerrain3D = lazy(() => import("./AssociationTerrain3D"));

export function AssociationTerrain({ lang, matrix }: { lang: Language; matrix: MatrixPayload }) {
  const [threeD, setThreeD] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [readout, setReadout] = useState("");
  const [width, setWidth] = useState(() => typeof window === "undefined" ? 0 : window.innerWidth);
  useEffect(() => { const resize = () => setWidth(window.innerWidth); window.addEventListener("resize", resize); return () => window.removeEventListener("resize", resize); }, []);
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => { const media = window.matchMedia("(prefers-reduced-motion: reduce)"); const change = () => setReducedMotion(media.matches); media.addEventListener("change", change); return () => media.removeEventListener("change", change); }, []);
  const eligible = typeof window !== "undefined" && is3dEligible({ reducedMotion, width });
  return <section className="association-terrain" aria-labelledby="terrain-title">
    <div className="section-head"><h3 id="terrain-title">{t(lang, "terrainTitle")}</h3><div className="segmented" role="group" aria-label={t(lang, "terrainTitle")}>
      <button type="button" className={!threeD ? "active" : ""} aria-pressed={!threeD} onClick={() => setThreeD(false)}>{t(lang, "terrain2d")}</button>
      <button type="button" className={threeD ? "active" : ""} aria-pressed={threeD} onClick={() => { setUnavailable(false); setThreeD(true); }}>{t(lang, "terrain3d")}</button>
    </div></div>
    {threeD && !eligible && <p className="note" role="status">{t(lang, "terrainUnavailable")}</p>}
    {threeD && eligible && !unavailable && <div className="terrain-canvas-wrap">
      <Suspense fallback={<p className="note" role="status">{t(lang, "terrainLoading")}</p>}>
        <AssociationTerrain3D matrix={matrix} onValue={setReadout} onContextLost={() => { setUnavailable(true); setThreeD(false); }} />
      </Suspense>
    </div>}
    {unavailable && <p className="note" role="status">{t(lang, "terrainContextLost")}</p>}
    <p className="muted small">{t(lang, "terrainScope")}</p>
    {readout && <p className="terrain-readout" aria-live="polite">{readout}</p>}
    <div className="heatmap-wrap terrain-data"><table className="heatmap-table" aria-label={t(lang, "terrainTitle")}><caption className="visually-hidden">{t(lang, "terrainTitle")}: {t(lang, "terrainScope")}</caption>
      <thead><tr><th scope="col">×</th>{matrix.labels.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{matrix.values.map((row, i) => <tr key={matrix.labels[i]}><th scope="row">{matrix.labels[i]}</th>{row.map((value, j) => <td key={matrix.labels[j]}>{value == null || !Number.isFinite(value) ? "—" : value.toFixed(3)}</td>)}</tr>)}</tbody>
    </table></div>
  </section>;
}
