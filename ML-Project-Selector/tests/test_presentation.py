import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def test_presentation_is_api_free_and_matches_tp2_evidence():
    app = (ROOT / "presentation/src/App.tsx").read_text()
    assert "fetch(" not in app
    assert 'type="file"' not in app
    evidence = json.loads((ROOT / "presentation/src/evidence.json").read_text())
    with (ROOT.parent / "tp2/results/model_comparison.csv").open() as source:
        expected = list(csv.DictReader(source))
    assert len(evidence) == len(expected)
    assert [round(row["Test RMSE"], 2) for row in evidence] == [float(row["Test RMSE"]) for row in expected]
    for path in (ROOT / "presentation/public/figures").iterdir():
        assert path.is_file() and path.stat().st_size > 100


def test_talk_contains_provenance_research_boundaries_and_no_fabricated_metrics():
    content = (ROOT / "presentation/src/content.ts").read_text()
    app = (ROOT / "presentation/src/App.tsx").read_text()
    assert "not proof of a universal best model" in content
    assert "2026" in app
    assert "model_comparison.csv" in app
    assert "not a cross-dataset selector evaluation" in app
    assert "universal best model" in content
