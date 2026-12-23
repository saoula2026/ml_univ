# University demo fixtures

These small, deterministic CSV files are synthetic and contain no real
personal data. They exist to exercise the upload workflow and to serve as
validated fallback datasets during a live demonstration.

| File | Scenario | Suggested run |
|---|---|---|
| `clean_numeric_classification.csv` | Clean numeric features, binary target | Supervised · classification · `label` |
| `regression.csv` | Clean numeric regression | Supervised · regression · `target` |
| `mixed_categorical_classification.csv` | Numeric + categorical features | Supervised · classification · `churn` |
| `missing_values_regression.csv` | Missing feature and target values | Supervised · regression · `price` |
| `arabic_columns_classification.csv` | Arabic headers (UTF-8 with BOM) | Supervised · classification · `النتيجة` |
| `id_columns_classification.csv` | Explicit text and numeric ID columns | Supervised · classification · `diagnosis` |
| `duplicate_records.csv` | Duplicate rows (flagged, not removed) | Supervised · classification · `outcome` |
| `unlabeled_clustering.csv` | No target; three visible groups | Unsupervised |
| `binary_target_regression.csv` | Binary 0/1 target used for regression warning | Supervised · regression · `outcome` |

Run the API preparation check with:

```bash
PYTHONPATH=src .venv/bin/python -m pytest tests/test_scientific_flow.py -q
```
