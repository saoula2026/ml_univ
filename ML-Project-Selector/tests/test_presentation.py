from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def test_presentation_is_static_and_uses_rtl_arabic_workflow():
    app = (ROOT / "presentation/src/App.tsx").read_text()
    assert "fetch(" not in app
    assert 'type="file"' not in app
    assert 'dir="rtl" lang="ar"' in app
    assert "لا يعرض نتائج نموذج" in app
    assert "Workflow" in app and "Holdout" in app


def test_talk_contains_provenance_research_boundaries_and_no_fabricated_metrics():
    content = (ROOT / "presentation/src/content.ts").read_text()
    app = (ROOT / "presentation/src/App.tsx").read_text()
    assert "not proof of a universal best model" in content
    assert "Workflow" in app and "Holdout" in app
    assert "لا يوجد نموذج meta-learning متدرّب" in app
    assert "لا ضمان تعميم" in app
    assert "universal best model" in content
