# External upload test fixtures

These five CSVs are **optional, real, public/permissive** tables stored
unmodified (except for renaming the extracted file) to exercise the upload
preview and analysis endpoints on messy, non-TP data. They are never used to
train the meta-learning selector and are never read by the course-study
notebook. Tests in `tests/test_external_fixtures.py` skip automatically if a
file is missing.

| File | Rows × columns | Source | Licence | Accessed | SHA-256 |
|---|---:|---|---|---|---|
| `penguins.csv` | 344 × 8 | Palmer Penguins (`penguins.csv`), https://github.com/allisonhorst/palmerpenguins (`inst/extdata/penguins.csv`) | CC0 1.0 Universal (public domain dedication) | 2026-12-22 | `f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93` |
| `winequality-red.csv` | 1599 × 12 | UCI Machine Learning Repository, Wine Quality (`winequality-red.csv`), https://archive.ics.uci.edu/ml/machine-learning-databases/wine-quality/winequality-red.csv | CC BY 4.0 | 2026-12-22 | `4a402cf041b025d4566d954c3b9ba8635a3a8a01e039005d97d6a710278cf05e` |
| `bank.csv` | 4521 × 17 | UCI Machine Learning Repository, Bank Marketing (`bank.csv` extracted losslessly from https://archive.ics.uci.edu/ml/machine-learning-databases/00222/bank.zip) | CC BY 4.0 | 2026-12-22 | `dc8d576e9bda0f41ee891251bd84bab9a39ce576cba715aac08adc2374a01fde` |
| `Absenteeism_at_work.csv` | 740 × 21 | UCI Machine Learning Repository, Absenteeism at Work (`Absenteeism_at_work.csv` extracted losslessly from https://archive.ics.uci.edu/static/public/445/absenteeism+at+work.zip) | CC BY 4.0 | 2026-12-22 | `41930631aa5b14f91fde29ae595cefad2beac464ddf837bf8150487e40038320` |
| `risk_factors_cervical_cancer.csv` | 858 × 36 | UCI Machine Learning Repository, Cervical Cancer (Risk Factors) (`risk_factors_cervical_cancer.csv`), https://archive.ics.uci.edu/ml/machine-learning-databases/00383/risk_factors_cervical_cancer.csv | CC BY 4.0 | 2026-12-22 | `8df193ad5c9ff4288fb4c401eef70dcd2cbda404ce7f82ac74c68cfc960ab063` |

## What each fixture exercises

- **`penguins.csv`**: comma-separated, mixed categorical/numeric columns,
  genuine missing values; supervised classification (`species`).
- **`winequality-red.csv`**: semicolon-separated with quoted headers, all
  numeric; supervised regression (`quality`).
- **`bank.csv`**: semicolon-separated with quoted string fields, many
  categorical columns; mixed-type classification (`y`).
- **`Absenteeism_at_work.csv`**: semicolon-separated, column names with spaces;
  numeric regression (`Absenteeism time in hours`).
- **`risk_factors_cervical_cancer.csv`**: comma-separated, `"?"` missing-value
  markers, quoted/numeric mix; classification (`Dx:Cancer`).

These files are provided for testing only; any analysis output is a quick
confirmation on the uploaded file and is not a benchmark claim. Attribution
for UCI datasets: Dua, D. and Graff, C. (2019). UCI Machine Learning
Repository [http://archive.ics.uci.edu/ml]. Irvine, CA: University of
California, School of Information and Computer Science. Palmer Penguins:
Gorman KB, Williams TD, Fraser WR (2014) dataset, curated by Allison Horst.
