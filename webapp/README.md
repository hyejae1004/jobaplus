# JobA!+ webapp

JobA!+ is a local-first web app for public-data setup, certificate recommendation, exam schedule lookup, eligibility review, course linkage, and study-plan guidance.

## Structure

```text
webapp/
  run.ps1
  run.sh
  front/
  backend/
  data/
  logs/
  infra/
```

## Run

Windows:

```powershell
cd webapp
.\run.ps1
```

If PowerShell blocks script execution with `PSSecurityException`, use the command wrapper:

```cmd
cd webapp
run.cmd
```

Or run PowerShell with a one-time bypass:

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

The runner checks Node.js, prepares local folders, creates a SQLite schema file, writes logs, and starts the app.

If Node.js is not registered in PATH, the runner checks common local install paths, including the Codex bundled Node path. If Node.js is still missing, it tries to install Node.js automatically:

1. Install Node.js LTS with `winget` in user scope.
2. If that fails, download portable Node.js into `webapp/.runtime/node`.

You can also set `NODE_EXE` manually:

```cmd
set NODE_EXE=C:\full\path\to\node.exe
run.cmd
```

If `npm` is available, the project can be run as a Next.js + TypeScript app after installing dependencies. If `npm` is not available, `run.ps1` starts a dependency-free local preview server so the screens can still be inspected immediately.

Default preview URL:

```text
http://127.0.0.1:4173
```

## Public deployment

This project can be deployed as a containerized Node app.

### Docker build

```powershell
cd webapp
docker build -t jobaplus-webapp .
docker run --rm -p 4173:4173 jobaplus-webapp
```

### Recommended public hosting

- Fly.io: suitable when keeping SQLite in the container stack with a mounted volume
- Railway: suitable when attaching a persistent volume
- Render: suitable when attaching a persistent disk

### Important note about SQLite

This app currently stores data in:

```text
data/jobaplus.sqlite
```

For public deployment, SQLite must live on persistent storage. If the platform restarts or redeploys without a mounted volume/disk, the DB file can be lost.

## Mobile web app / PWA

This project now exposes:

- `/manifest.webmanifest`
- `/sw.js`
- `/icons/icon.svg`

When deployed to a public HTTPS URL, mobile users can:

1. Open the site in the browser
2. Choose "Add to Home Screen" or "Install App"
3. Launch JobA!+ like an installed web app

### Important note about mobile

Mobile browsers do not practically run this Node server inside the browser tab. The recommended model is:

- deploy the server publicly
- access it from mobile
- install it as a PWA

If true on-device local server/runtime is required later, the next step should be a Capacitor or React Native wrapper with SQLite and API sync reworked for mobile-native storage.

## Cloudflare Pages deployment

This repository now includes a Cloudflare Pages MVP structure:

```text
webapp/
  functions/
  public/
  migrations/
  wrangler.toml
```

### Pages project settings

When creating the Cloudflare Pages project:

- Framework preset: `None`
- Build command: leave empty
- Build output directory: `webapp/public`
- Root directory: `webapp`

### D1 binding

- Binding name: `DB`
- Database name: `jobaplus-db`

### Current Pages MVP scope

- Intro page
- Admin page for OpenAPI dataset key management
- Recommendation page for certificate-first learning flow
- D1-backed seed data
- PWA install support

### Notes

- The current local preview server remains available for local inspection.
- The Cloudflare Pages implementation is the deployable public MVP path.
- More of the existing local preview functionality can be migrated onto Pages Functions incrementally.

## Data

- SQLite database target: `data/jobaplus.sqlite`
- SQLite schema: `backend/src/db/schema.sql`
- Local mock store for the dependency-free preview: `data/local-store.json`
- Logs: `logs/`

Authentication keys are local-only and must not be committed.
