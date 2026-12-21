from mlselector.meta_selector import recommend


def test_rules_selector_returns_three_reasoned_course_candidates():
    result = recommend({"task": "classification", "n_samples": 100, "n_features": 4,
                        "classification": {"class_counts": {"0": 50, "1": 50}}}, [])
    assert result["status"] == "rules_shortlist"
    assert len(result["recommendations"]) == 3
    assert all(r["reason"] and r["rule_id"] for r in result["recommendations"])
