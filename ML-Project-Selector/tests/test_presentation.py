from pathlib import Path
import json
import runpy


ROOT = Path(__file__).resolve().parents[1]


def test_public_assets_exclude_historical_test_evidence():
    files = {p.relative_to(ROOT / 'presentation/public').as_posix()
             for p in (ROOT / 'presentation/public').rglob('*') if p.is_file()}
    assert files == {'images/locked-evidence-placeholder.svg'}


def test_refresh_exports_only_training_data_consumed_by_the_chart(tmp_path):
    coursework = tmp_path / 'course'
    (coursework / 'results').mkdir(parents=True)
    (coursework / 'results/model_comparison.csv').write_text(
        'Model,Train RMSE,Test RMSE\nOLS,12.34,987.65\nRidge,23.45,876.54\n')
    module = runpy.run_path(str(ROOT / 'scripts/prepare_presentation.py'), run_name='test_refresh')
    destination = tmp_path / 'deck'
    module['prepare'](coursework, destination)
    assert json.loads((destination / 'src/training.json').read_text()) == [
        ['OLS', 12.34], ['Ridge', 23.45]]
    assert {p.relative_to(destination).as_posix() for p in destination.rglob('*') if p.is_file()} == {'src/training.json'}
    assert 'import chart from "./training.json"' in (ROOT / 'presentation/src/App.tsx').read_text()


def test_presentation_is_static_arabic_first_and_contains_the_eight_visual_sections():
    app = (ROOT / "presentation/src/App.tsx").read_text()
    html = (ROOT / "presentation/index.html").read_text()
    assert 'lang="ar" dir="rtl"' in html
    assert 'dir={ar ? "rtl" : "ltr"}' in app
    assert "fetch(" not in app and 'type="file"' not in app
    assert "requestFullscreen" in app and "ArrowRight" in app
    assert 'data-theme={dark ? "dark" : "light"}' in app
    for label in ["Why a workflow?", "Who is affected?", "Separate the roles", "How the data moves", "Three tasks, three evidence types", "Why protect the test?", "What did the example show?", "What do we know?"]:
        assert label in app
    assert "@media (prefers-reduced-motion: reduce)" in (ROOT / "presentation/src/styles.css").read_text()


def test_presentation_sources_only_training_values_and_marks_unconfirmed_questions():
    app = (ROOT / "presentation/src/App.tsx").read_text()
    source = (ROOT / "content/source.md").read_text()
    prompt = (ROOT / "content/image-prompts.md").read_text()
    assert "Training RMSE · not CV" in app
    assert "Test RMSE · lower is better" not in app
    assert "selected winner is evaluated once" in source
    assert "does not establish generalization" in source
    assert "Questions that cannot be confirmed" in source
    assert "Invalid credential" in prompt
    assert (ROOT / "presentation/public/images/locked-evidence-placeholder.svg").is_file()
