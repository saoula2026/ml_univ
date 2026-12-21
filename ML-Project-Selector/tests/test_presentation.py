from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]


def test_presentation_is_static_and_uses_rtl_arabic_workflow():
    app = (ROOT / "presentation/src/App.tsx").read_text()
    assert "fetch(" not in app
    assert 'type="file"' not in app
    assert 'dir={ar?"rtl":"ltr"} lang={ar?"ar":"en"}' in app
    assert "Workflow" in app and "Holdout" in app
    assert "requestFullscreen" in app and "ArrowRight" in app
    assert "data-theme={dark?\"dark\":\"light\"}" in app
    lessons = (ROOT / "presentation/src/Lessons.tsx").read_text()
    assert "Internal indices do not prove meaningful groups" in lessons
    assert "not a validated general-purpose selector" in lessons
    assert "Gemini was unavailable" in lessons
    assert len(re.findall(r'^  \["', lessons, re.M)) == 8
    styles = (ROOT / "presentation/src/styles.css").read_text()
    assert "@media(prefers-reduced-motion:reduce)" in styles


def test_talk_contains_provenance_research_boundaries_and_no_fabricated_metrics():
    content = (ROOT / "presentation/src/content.ts").read_text()
    app = (ROOT / "presentation/src/App.tsx").read_text()
    assert "not proof of a universal best model" in content
    assert "Workflow" in app and "Holdout" in app
    assert "لا محدد متعلّم" in app
    assert "universal best model" in content
