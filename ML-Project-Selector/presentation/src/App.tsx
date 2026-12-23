import { useCallback, useEffect, useMemo, useState } from "react";
import { buildSlides, type Lang } from "./slides";

type Theme = "light" | "dark";

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [theme, setTheme] = useState<Theme>("light");
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const slides = useMemo(() => buildSlides(lang), [lang]);
  const total = slides.length;
  const rtl = lang === "ar";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
  }, [lang, rtl]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const onFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.querySelector<HTMLElement>(".deck")?.requestFullscreen?.();
    } catch {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  }, []);

  const fsLabel = isFullscreen
    ? (rtl ? "الخروج من ملء الشاشة" : "Exit fullscreen")
    : (rtl ? "ملء الشاشة" : "Fullscreen");

  const goTo = useCallback(
    (i: number) => {
      setIndex((cur) => {
        const next = Math.max(0, Math.min(total - 1, i));
        if (next === cur) return cur;
        setDirection(next > cur ? "next" : "prev");
        return next;
      });
    },
    [total],
  );

  const goNext = useCallback(() => goTo(index + 1), [goTo, index]);
  const goPrev = useCallback(() => goTo(index - 1), [goTo, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (rtl) goPrev();
        else goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (rtl) goNext();
        else goPrev();
      } else if (e.key === "Home") {
        e.preventDefault();
        goTo(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goTo(total - 1);
      } else if (e.key === " " || e.key === "PageDown") {
        if (tag === "BUTTON") return;
        e.preventDefault();
        goNext();
      } else if (e.key === "PageUp") {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, goTo, rtl, total]);

  const slide = slides[index];

  return (
    <div className={`deck ${isFullscreen ? "is-fullscreen" : ""}`} data-theme={theme} dir={rtl ? "rtl" : "ltr"}>
      <header className="deck-top">
        <div className="deck-brand">
          <span className="brand-dot" />
          <span>{rtl ? "مُنتقي الخوارزميات" : "ML Algorithm Selector"}</span>
        </div>
        <div className="deck-controls">
          <button
            type="button"
            className="control-btn"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-label={rtl ? "تبديل السمة" : "Toggle theme"}
            title={rtl ? "تبديل السمة" : "Toggle theme"}
          >
            {theme === "light" ? "☾" : "☀"}
          </button>
          <button
            type="button"
            className="control-btn"
            onClick={toggleFullscreen}
            aria-label={fsLabel}
            title={fsLabel}
          >
            {isFullscreen ? "↙" : "⛶"}
          </button>
          <div className="lang-switch" role="group" aria-label={rtl ? "اللغة" : "Language"}>
            <button
              type="button"
              className={lang === "en" ? "active" : ""}
              onClick={() => setLang("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={lang === "ar" ? "active" : ""}
              onClick={() => setLang("ar")}
            >
              ع
            </button>
          </div>
        </div>
      </header>

      <main className="stage">
        <article
          key={`${index}-${lang}`}
          className={`slide slide-${direction} ${slide.id === "title" ? "is-title" : ""}`}
          aria-live="polite"
        >
          <p className="slide-kicker">{slide.kicker}</p>
          <h1 className="slide-title">{slide.title}</h1>
          <div className="slide-content">{slide.content}</div>
        </article>
      </main>

      <footer className="deck-bottom">
        <button
          type="button"
          className="nav-btn"
          onClick={goPrev}
          disabled={index === 0}
          aria-label={rtl ? "الشريحة السابقة" : "Previous slide"}
        >
          {rtl ? "→" : "←"}
        </button>

        <div className="progress-area">
          <div className="progress-track" aria-hidden="true">
            <div
              className="progress-fill"
              style={{ width: `${((index + 1) / total) * 100}%` }}
            />
          </div>
          <div className="dots" role="tablist" aria-label={rtl ? "الشرائح" : "Slides"}>
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`${i + 1} / ${total}`}
                className={`dot ${i === index ? "active" : ""}`}
                onClick={() => goTo(i)}
              />
            ))}
          </div>
          <span className="counter">
            {index + 1} / {total}
          </span>
        </div>

        <button
          type="button"
          className="nav-btn"
          onClick={goNext}
          disabled={index === total - 1}
          aria-label={rtl ? "الشريحة التالية" : "Next slide"}
        >
          {rtl ? "←" : "→"}
        </button>
      </footer>
    </div>
  );
}
