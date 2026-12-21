# Separate deployment guide

The two frontends are independent Vite applications. Each folder has its own `package.json`, `package-lock.json`, `src`, `public` assets, TypeScript configuration, and production build. Neither frontend imports code from the other.

## Vercel project 1 — presentation

- **Root Directory:** `ML-Project-Selector/presentation`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment variables:** none

The presentation is a static offline deck. It does not call the Python API.

## Vercel project 2 — dashboard

- **Root Directory:** `ML-Project-Selector/src/dashboard`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment variable:** `VITE_API_URL=https://YOUR-API-HOST.example.com`

`VITE_API_URL` is compiled into the dashboard and is used for every `/api/...` request in production. When it is blank during local development, Vite uses the configured local proxy target (`MLSELECTOR_API_URL`, default `http://127.0.0.1:8000`).

## Python API hosting

**Restricted-access prototype only:** the API has no authentication or authorization. Do not expose it publicly as-is. CORS is not access control. A public service requires authentication, authorization, upload/job quotas, rate limits, resource isolation and an appropriate data-retention policy before exposure.

The API is FastAPI with background benchmark jobs, SQLite persistence, local uploaded files, and generated plots/reports. Host it on a Python service such as Render, Railway, Fly.io, or a VM/container with persistent storage. A serverless static frontend host is not an API host for this workload.

Minimum API process:

```bash
uvicorn mlselector.api:app --app-dir src --host 0.0.0.0 --port $PORT
```

Set these API environment variables:

```text
MLSELECTOR_DB_PATH=/persistent/mlselector.sqlite3
MLSELECTOR_UPLOAD_DIR=/persistent/uploads
MLSELECTOR_MAX_UPLOAD_BYTES=10000000
MLSELECTOR_CORS_ORIGINS=https://YOUR-DASHBOARD.vercel.app
```

Add the final dashboard origin, including any custom domain, to `MLSELECTOR_CORS_ORIGINS` as a comma-separated list. The deployed dashboard must not be described as working until `VITE_API_URL` points to a live API and the API health, CSV inspection, job, results, plot, and report routes have been exercised against that deployed service.

## Verification commands

From `ML-Project-Selector/`, install each frontend independently with `npm --prefix presentation ci` and `npm --prefix src/dashboard ci`, then run:

```bash
PYTHONPATH=src pytest -q
python -m compileall -q src tests scripts
npm --prefix presentation run build
npm --prefix src/dashboard run build
npm --prefix src/dashboard test
```

Dashboard `npm test` runs request/deployment boundary tests without a live server. Presentation `npm test` checks the existing `presentation/dist/` assets as well as the live deck: run its production build above first, because the test command does not build it automatically. Browser suites require Chromium installed for Playwright (or `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` for the dashboard suite), the API, and both frontend servers. Start the API/dashboard from this checkout with `python scripts/dev.py --api-port 8001 --dashboard-port 5177`, and the presentation with `npm --prefix presentation run dev -- --host 127.0.0.1 --port 5181 --strictPort`. Then run separately:

```bash
PRESENTATION_URL=http://127.0.0.1:5181 npm --prefix presentation test
DASHBOARD_URL=http://127.0.0.1:5177 PRESENTATION_URL=http://127.0.0.1:5181 npm --prefix src/dashboard run test:browser
```

Use explicit URLs: a stale server on a default port can exercise another checkout. These local checks do not establish remote deployment functionality. No production API host has been confirmed or exercised.
