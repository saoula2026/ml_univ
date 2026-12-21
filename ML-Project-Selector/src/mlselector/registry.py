"""Model registry derived from the TP notebooks (verified imports).

Each entry owns: estimator factory, preprocessing family (scale or not),
optional compact GridSearch space. Preprocessing always lives INSIDE the
Pipeline so it is refit on each training fold (no leakage) — this fixes
TP3's scale-once-before-CV pattern.
"""
from __future__ import annotations

import numpy as np
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, PolynomialFeatures, OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import FeatureUnion
from sklearn.impute import SimpleImputer
from sklearn.compose import make_column_selector
from sklearn.linear_model import (
    LogisticRegression, Perceptron, LinearRegression, Ridge, Lasso,
)
from sklearn.neural_network import MLPClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.svm import SVC

SEED = 42


def _pipe(steps: list) -> Pipeline:
    preprocess = ColumnTransformer([
        ("numeric", Pipeline([("imputer", SimpleImputer(strategy="median"))]),
         make_column_selector(dtype_include=np.number)),
        ("categorical", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]), make_column_selector(dtype_exclude=np.number)),
    ], remainder="drop")
    return Pipeline([("imputer", preprocess)] + steps)


def _scaled(estimator, name="model"):
    return _pipe([("scaler", StandardScaler()), (name, estimator)])


def _plain(estimator, name="model"):
    return _pipe([(name, estimator)])


def _poly(estimator, name="model"):
    main = "linear_model" if isinstance(
        estimator, (LinearRegression, Ridge, Lasso)) else name
    return _pipe([
        ("poly", PolynomialFeatures(degree=2, include_bias=False)),
        ("scaler", StandardScaler()),
        (main, estimator),
    ])


def classification_specs() -> dict[str, dict]:
    return {
        "logistic_regression": {
            "label": "Logistic Regression", "scale": True,
            "build": lambda: _scaled(LogisticRegression(max_iter=1000, random_state=SEED)),
            "param_grid": {"model__C": [0.1, 1.0, 10.0]}},
        "poly_logistic_regression": {
            "label": "Polynomial Logistic Regression", "scale": True,
            "build": lambda: _poly(LogisticRegression(max_iter=1000, random_state=SEED)),
            "param_grid": {"model__C": [0.1, 1.0, 10.0]}},
        "perceptron": {
            "label": "Perceptron", "scale": True,
            "build": lambda: _scaled(Perceptron(max_iter=1000, tol=1e-3, random_state=SEED)),
            "param_grid": {"model__alpha": [0.0001, 0.001, 0.01]}},
        "mlp": {
            "label": "Multi-Layer Perceptron", "scale": True,
            "build": lambda: _scaled(MLPClassifier(max_iter=1000, random_state=SEED)),
            "param_grid": {"model__hidden_layer_sizes": [(20,), (50,)],
                           "model__alpha": [0.0001, 0.01]}},
        "decision_tree_entropy": {
            "label": "Decision Tree (entropy)", "scale": False,
            "build": lambda: _plain(DecisionTreeClassifier(
                criterion="entropy", max_depth=3, random_state=SEED)),
            "param_grid": {"model__max_depth": [2, 3, 5, None],
                           "model__min_samples_leaf": [1, 2]}},
        "decision_tree_gini": {
            "label": "Decision Tree (gini)", "scale": False,
            "build": lambda: _plain(DecisionTreeClassifier(
                criterion="gini", max_depth=3, random_state=SEED)),
            "param_grid": {"model__max_depth": [2, 3, 5, None],
                           "model__min_samples_leaf": [1, 2]}},
        "random_forest": {
            "label": "Random Forest", "scale": False,
            "build": lambda: _plain(RandomForestClassifier(random_state=SEED)),
            "param_grid": {"model__n_estimators": [100, 200],
                           "model__max_depth": [None, 5, 10],
                           "model__min_samples_leaf": [1, 2]}},
        "knn": {
            "label": "K-Nearest Neighbors", "scale": True,
            "build": lambda: _scaled(KNeighborsClassifier()),
            "param_grid": {"model__n_neighbors": [3, 5, 7],
                           "model__weights": ["uniform", "distance"]}},
        "gaussian_nb": {
            "label": "Gaussian Naive Bayes", "scale": False,
            "build": lambda: _plain(GaussianNB()),
            "param_grid": {"model__var_smoothing": [1e-11, 1e-9, 1e-7]}},
        "linear_svm": {
            "label": "Linear SVM", "scale": True,
            "build": lambda: _scaled(SVC(kernel="linear", probability=True, random_state=SEED)),
            "param_grid": {"model__C": [0.1, 1.0, 10.0]}},
        "rbf_svm": {
            "label": "RBF SVM", "scale": True,
            "build": lambda: _scaled(SVC(kernel="rbf", probability=True, random_state=SEED)),
            "param_grid": {"model__C": [0.5, 1.0, 10.0],
                           "model__gamma": ["scale", 0.1]}},
    }


def _bmi_only(estimator):
    """Simple linear regression on the single `bmi` feature (TP2 model 1).
    Diabetes feature order is age, sex, bmi, ... (asserted in tests);
    selection happens INSIDE the pipeline, fitted per fold."""
    from sklearn.preprocessing import FunctionTransformer
    return _pipe([
        ("select_bmi", FunctionTransformer(
            lambda X: X.iloc[:, [2]] if hasattr(X, "iloc") else X[:, [2]], validate=False)),
        ("regressor", estimator)])


def regression_specs() -> dict[str, dict]:
    return {
        "simple_bmi": {
            "label": "Simple Linear Regression (BMI only)", "scale": False,
            "build": lambda: _bmi_only(LinearRegression())},
        "multiple_linear": {
            "label": "Multiple Linear Regression (OLS)", "scale": False,
            "build": lambda: _plain(LinearRegression(), "regressor"),
            "param_grid": {"regressor__fit_intercept": [True, False]}},
        "poly_ols": {
            "label": "Polynomial Regression deg2 (OLS)", "scale": True,
            "build": lambda: _poly(LinearRegression()),
            "param_grid": {"linear_model__fit_intercept": [True, False]}},
        "ridge": {
            "label": "Ridge (L2)", "scale": True,
            "build": lambda: _scaled(Ridge()),
            "param_grid": {"model__alpha": [0.1, 1.0, 10.0, 20.0, 100.0]}},
        "lasso": {
            "label": "Lasso (L1)", "scale": True,
            "build": lambda: _scaled(Lasso(max_iter=10000)),
            "param_grid": {"model__alpha": [0.1, 0.5, 1.0, 2.0, 4.0, 10.0]}},
        "poly_ridge": {
            "label": "Polynomial + Ridge", "scale": True,
            "build": lambda: _poly(Ridge()),
            "param_grid": {"linear_model__alpha": [1.0, 10.0, 100.0, 1000.0]}},
        "poly_lasso": {
            "label": "Polynomial + Lasso", "scale": True,
            "build": lambda: _poly(Lasso(max_iter=10000)),
            "param_grid": {"linear_model__alpha": [0.5, 1.0, 4.0, 10.0]}},
    }


# Brief §8 registry metadata: probability availability, applicable
# diagnostics, and known limitations per algorithm family.
MODEL_META: dict[str, dict] = {
    "logistic_regression": {"probabilities": True, "diagnostics": "confusion matrix, ROC-AUC",
                            "limitations": "Linear boundary; sensitive to unscaled features (scaled here)."},
    "poly_logistic_regression": {"probabilities": True, "diagnostics": "confusion matrix, ROC-AUC",
                                 "limitations": "Degree-2 expansion can overfit small datasets (TP3 conclusion)."},
    "perceptron": {"probabilities": False, "diagnostics": "confusion matrix",
                   "limitations": "No probability estimates; only linearly separable problems converge."},
    "mlp": {"probabilities": True, "diagnostics": "confusion matrix, ROC-AUC",
            "limitations": "Sensitive to scaling/seed; costlier on tiny datasets."},
    "decision_tree_entropy": {"probabilities": True, "diagnostics": "confusion matrix, tree structure",
                              "limitations": "Single tree (depth=3 here) has high variance."},
    "decision_tree_gini": {"probabilities": True, "diagnostics": "confusion matrix, tree structure",
                           "limitations": "Single tree (depth=3 here) has high variance."},
    "random_forest": {"probabilities": True, "diagnostics": "confusion matrix, ROC-AUC, CV-tuned grid",
                      "limitations": "No scaling needed; still affected by label imbalance."},
    "knn": {"probabilities": True, "diagnostics": "confusion matrix",
            "limitations": "Distance-based: scaling is essential; suffers in high dimensions."},
    "gaussian_nb": {"probabilities": True, "diagnostics": "confusion matrix",
                    "limitations": "Independence + Gaussian assumptions; variant-dependent scaling (none applied)."},
    "linear_svm": {"probabilities": True, "diagnostics": "confusion matrix, ROC-AUC",
                   "limitations": "Linear margin only; probabilities are Platt-scaled estimates."},
    "rbf_svm": {"probabilities": True, "diagnostics": "confusion matrix, ROC-AUC, CV-tuned grid",
                "limitations": "Kernel/C/gamma sensitive; scaling essential."},
    "simple_bmi": {"probabilities": False, "diagnostics": "predicted-vs-actual narrative via metrics",
                   "limitations": "Uses one feature only — educational baseline (TP2), expected to underperform multivariate models."},
    "multiple_linear": {"probabilities": False, "diagnostics": "MAE/RMSE/R2",
                        "limitations": "OLS sensitive to multicollinearity (see TP2 VIF analysis)."},
    "poly_ols": {"probabilities": False, "diagnostics": "MAE/RMSE/R2",
                 "limitations": "65 terms on 442 rows: TP2 showed overfitting vs regularized variants."},
    "ridge": {"probabilities": False, "diagnostics": "MAE/RMSE/R2, alpha path via CV grid",
              "limitations": "Shrinks but never zeroes coefficients; scale-sensitive penalty (scaled here)."},
    "lasso": {"probabilities": False, "diagnostics": "MAE/RMSE/R2, active-feature sparsity",
              "limitations": "Scale-sensitive penalty (scaled here); may drop correlated features arbitrarily."},
    "poly_ridge": {"probabilities": False, "diagnostics": "MAE/RMSE/R2",
                   "limitations": "Needs strong regularization; sensitive to alpha choice."},
    "poly_lasso": {"probabilities": False, "diagnostics": "MAE/RMSE/R2, active-feature count",
                   "limitations": "Needs strong regularization; interaction terms hard to interpret."},
    "kmeans": {"probabilities": False, "diagnostics": "inertia sweep (elbow), silhouette",
               "limitations": "Assumes spherical clusters; k chosen by silhouette here may differ from elbow choice (TP4 iris: k=3)."},
    "agglomerative": {"probabilities": False, "diagnostics": "linkage x k silhouette sweep",
                      "limitations": "Linkage choice changes results; dendrogram readability is subjective on large n."},
    "dbscan": {"probabilities": False, "diagnostics": "eps x min_samples sweep, noise ratio",
               "limitations": "Density-based: single eps may fail on varying-density data; metrics must ignore noise carefully."},
}


def model_meta(model_key: str) -> dict:
    return dict(MODEL_META.get(model_key, {}))
