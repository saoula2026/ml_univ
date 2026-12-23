import type { HealthResult, Language } from "../api";
import type { Theme } from "../theme";
import { t } from "../i18n";

interface Props {
  lang: Language;
  onLanguage: (lang: Language) => void;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  health: "checking" | "ok" | "offline";
  healthInfo?: HealthResult | null;
}

export function AppHeader({ lang, onLanguage, theme, onTheme, health, healthInfo }: Props) {
  return (
    <header className="topbar">
      <div className="brand-lockup">
        <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>
        <div className="brand">
          <p className="eyebrow">{t(lang, "observatory")}</p>
          <h1>{t(lang, "appTitle")}</h1>
          <p>{t(lang, "appSubtitle")}</p>
        </div>
      </div>
      <div className="topbar-actions">
        <div className="service-status" aria-label={t(lang, "poweredBy")}>
          <span className={`status-indicator ${health}`} aria-hidden="true" />
          <span>{health === "ok" ? t(lang, "apiConnected") : health === "checking" ? "…" : t(lang, "apiOffline")}</span>
          {healthInfo && health === "ok" && (
            <span className="service-model">
              {healthInfo.meta_model_loaded ? t(lang, "modelLoaded") : t(lang, "modelMissing")}
            </span>
          )}
        </div>
        <div className="control-group" role="group" aria-label={t(lang, "theme")}>
          <button type="button" aria-label={t(lang, "themeLight")} aria-pressed={theme === "light"} className={theme === "light" ? "active" : ""} onClick={() => onTheme("light")}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg></button>
          <button type="button" aria-label={t(lang, "themeDark")} aria-pressed={theme === "dark"} className={theme === "dark" ? "active" : ""} onClick={() => onTheme("dark")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z" /></svg></button>
        </div>
        <div className="lang-switch" role="group" aria-label={t(lang, "language")}>
          <button type="button" className={lang === "en" ? "active" : ""} aria-pressed={lang === "en"} onClick={() => onLanguage("en")}>EN</button>
          <button type="button" className={lang === "ar" ? "active" : ""} aria-pressed={lang === "ar"} onClick={() => onLanguage("ar")}>عربي</button>
        </div>
      </div>
    </header>
  );
}
