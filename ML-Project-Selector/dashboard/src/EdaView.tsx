import type { EdaResult, Language } from "./api";
import { Heatmap } from "./Charts";
import { localizeIssue, t } from "./i18n";
import { AssociationTerrain } from "./components/AssociationTerrain";

export function EdaView({ eda, lang }: { eda: EdaResult; lang: Language }) {
  return (
    <section className="card eda-card">
      <div className="section-head">
        <h2>{t(lang, "edaTitle")}</h2>
        <span className="badge soft">
          {eda.sampled_rows} / {eda.n_rows} {t(lang, "rowsLabel")}
        </span>
      </div>
      {eda.warnings.map((w) => (
        <p className="note" key={w.code}>{w.code === "eda_column_cap" ? t(lang, "edaColumnCap") : w.code === "eda_row_sample" ? t(lang, "edaRowSample") : localizeIssue(lang, w.code, w.message)}</p>
      ))}

      <div className="eda-heatmaps">
        <div>
          <h3>{t(lang, "edaPearson")}</h3>
          {eda.pearson ? (
            <Heatmap
              labels={eda.pearson.labels}
              values={eda.pearson.values}
              diverging
              ariaLabel={t(lang, "edaPearson")}
            />
          ) : (
            <p className="muted small">{t(lang, "edaEmpty")}</p>
          )}
          <p className="muted small">{t(lang, "edaPearsonNote")}</p>
        </div>
        <div>
          <h3>{t(lang, "edaMutualInfo")}</h3>
          {eda.mutual_information ? (
            <Heatmap
              labels={eda.mutual_information.labels}
              values={eda.mutual_information.values}
              diverging={false}
              ariaLabel={t(lang, "edaMutualInfo")}
            />
          ) : (
            <p className="muted small">{t(lang, "edaEmpty")}</p>
          )}
          <p className="muted small">{t(lang, "edaMINote")}</p>
        </div>
      </div>
      {eda.mutual_information && <AssociationTerrain lang={lang} matrix={eda.mutual_information} />}
      <p className="note">{t(lang, "edaScopeNote")}</p>

      <div className="insight-grid">
        <div className="insight-card">
          <h4>{t(lang, "edaMissing")}</h4>
          {eda.missing.length === 0 ? (
            <p className="muted small">—</p>
          ) : (
            <ul>
              {eda.missing.slice(0, 12).map((m) => (
                <li key={m.column}>
                  {m.column}: {m.missing} ({(m.rate * 100).toFixed(1)}%)
                </li>
              ))}
              {eda.missing.length > 12 && <li>… +{eda.missing.length - 12}</li>}
            </ul>
          )}
        </div>
        <div className="insight-card">
          <h4>{t(lang, "edaConstants")}</h4>
          <p className="small">{eda.constant_columns.length ? eda.constant_columns.join(", ") : "—"}</p>
          <h4>{t(lang, "edaDuplicateRows")}</h4>
          <p className="small">{eda.duplicate_rows}</p>
          <h4>{t(lang, "edaDuplicateColumns")}</h4>
          <p className="small">
            {eda.duplicate_columns.length
              ? eda.duplicate_columns.map((p) => p.join(" = ")).join(", ")
              : "—"}
          </p>
        </div>
        <div className="insight-card">
          <h4>{t(lang, "edaHighCorr")}</h4>
          {eda.high_correlation_pairs.length === 0 ? (
            <p className="muted small">—</p>
          ) : (
            <ul>
              {eda.high_correlation_pairs.slice(0, 10).map((p) => (
                <li key={`${p.a}-${p.b}`}>{p.a} × {p.b}: {p.pearson.toFixed(3)}</li>
              ))}
            </ul>
          )}
          <h4>{t(lang, "edaIdentifiers")}</h4>
          {eda.potential_identifiers.length === 0 ? (
            <p className="muted small">—</p>
          ) : (
            <ul>
              {eda.potential_identifiers.map((p) => (
                <li key={String(p.column)}>
                  {String(p.column)} ({String(p.confidence)})
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="insight-card">
          <h4>{t(lang, "edaCategorical")}</h4>
          {eda.categorical_columns.length === 0 ? (
            <p className="muted small">—</p>
          ) : (
            <ul>
              {eda.categorical_columns.slice(0, 10).map((c) => (
                <li key={c.column}>
                  {c.column} ({c.n_unique}):{" "}
                  {c.top_values.map((v) => `${v.value} (${v.count})`).join(", ")}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {eda.numeric_distributions.length > 0 && (
        <div className="distributions">
          <h3>{t(lang, "edaDistributions")}</h3>
          <div className="distribution-grid">
            {eda.numeric_distributions.slice(0, 8).map((d) => {
              const maxCount = Math.max(1, ...d.bins.map((b) => b.count));
              return (
                <div className="distribution-card" key={d.column}>
                  <div className="dist-head">
                    <b title={d.column}>{d.column}</b>
                    <span className="muted small">
                      {d.mean.toFixed(2)} ± {d.std.toFixed(2)}
                    </span>
                  </div>
                  <div className="histogram">
                    {d.bins.map((b, i) => (
                      <i
                        key={i}
                        style={{ height: `${Math.max(4, (b.count / maxCount) * 100)}%` }}
                        title={`${b.from.toFixed(2)}–${b.to.toFixed(2)}: ${b.count}`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
