# Sulyap Lasalyano

Sulyap Lasalyano is a web-based AR + ML museum experience for the DLSU-D AEA-IRC Presidents' Memorabilia Gallery.

Visitors can point a phone camera at supported memorabilia and the system attempts real-time recognition using a YOLO/ONNX pipeline, then presents contextual content in an interactive UI.

> **Official public UI:** the museum hall in `hall/` (home, Live Scan, 3D Knowledge Graph, president browse). `frontend/` is Curator Desk only — do not send visitors to `:3000`.

## Core Features

- Museum hall public site (static files) with president browse, Live Scan, and the Knowledge Graph
- Catalog records, images, and 3D models live in `hall/` and are served with the site
- Browser-based Live Scan with on-device YOLOv8/ONNX inference (~147 classes)
- Installable offline shell: pages, catalog text, and images are precached; 3D models cache on first view
- Curator desk edits `hall/public/data/catalog.json` on the local hall server, then git commit and push
- ML workspace under `ml/` for training, exports, and evaluation artifacts

## Tech Stack

- Public UI: static museum hall in `hall/`
- Curator desk: `hall/curator.html` on the local hall server
- Legacy API: FastAPI under `backend/` (not used by the public site)
- ML: Ultralytics YOLOv8, PyTorch, ONNX
- Deployment: Vercel (`hall/`) — see `docs/DEPLOYMENT.md`

## Repository Structure

```text
sulyap-lasalyano/                 # this Git repo
+-- hall/                        # Official public UI (museum hall)
+-- backend/                     # FastAPI API, catalog sync, Storage uploads
+-- frontend/                    # Curator Desk (Next.js) — not the visitor app
+-- supabase/                    # Postgres schema + catalog seed
+-- data/imports/                # Local memorabilia workbook copies (gitignored)
+-- ml/                          # Training scripts, datasets, runs, weights
+-- docs/                        # DEPLOYMENT.md, OPS_RUNBOOK.md, SUPABASE_SETUP.md
+-- README.md
```

## Local Development

### 1) Clone

```bash
git clone https://github.com/gecapistrano/sulyap-lasalyano.git
cd sulyap-lasalyano
npm install
```

Running `npm install` at the repository root sets `core.hooksPath` to `.githooks/`. The `commit-msg` hook removes any line containing `cursoragent@cursor.com` from the final commit message so automated Cursor co-author trailers are not pushed to GitHub.

### 2) Museum hall + API (public app)

```bash
npm run dev
```

- Hall: [http://127.0.0.1:8765/](http://127.0.0.1:8765/)
- API: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

Scan, Browse, and the Knowledge Graph read `hall/public/data/catalog.json`. Use this server (not `python -m http.server`) so ONNX/WASM MIME types stay correct. `/curator` on this server can save the catalog file.

### 3) Curator desk (staff only)

With the hall server running, open `http://127.0.0.1:8765/curator`. Saves write `hall/public/data/catalog.json` and images under `hall/assets/catalog/`. Commit and push to publish. The hosted site cannot write those files.

### 4) Backend (if started on its own)

```bash
cd backend
python -m venv .venv
# Windows:
.\.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host localhost --port 8000
```

Backend default URL: `http://localhost:8000`

On startup the API mirrors catalog rows both ways (Supabase ↔ `backend/sulyap.db`). Users and password hashes are never copied. Photos belong in Supabase Storage (`python scripts/upload_catalog_photos.py` from `backend/`).

## Environment Notes

- Configure Curator env in `frontend/.env.local` (`NEXT_PUBLIC_API_BASE_URL`)
- Configure backend env in `backend/.env`
- For split hosting (Vercel + Render), use `COOKIE_SAMESITE=none` + `COOKIE_SECURE=true` and set `FRONTEND_ORIGINS` to the Vercel origin(s)
- **Supabase:** [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md) · **Deploy:** [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) · **Ops:** [`docs/OPS_RUNBOOK.md`](docs/OPS_RUNBOOK.md)

## Vercel (project URL and domain)

**Free `vercel.app` URL (team projects):** Vercel assigns a stable production hostname in the form **`https://<project-name>-<team-slug>.vercel.app`**. For this repo’s redirect and CORS examples we use **`https://sulyap-lasalyano-gecapistranos-projects.vercel.app`**. Longer URLs (with `-git-main-` or a deployment id) also appear in the dashboard; see [Generated deployment URLs](https://vercel.com/docs/deployments/generated-urls).

**Shorter `https://sulyap-lasalyano.vercel.app`:** That hostname is **not** guaranteed for every team/project. To try to attach it: **Project → Settings → Domains → Add** `sulyap-lasalyano.vercel.app`. If Vercel accepts it, it will show as verified with no DNS changes. If it is unavailable or not offered, use the **`…-gecapistranos-projects.vercel.app`** URL above for links and backend `FRONTEND_ORIGINS`.

Under **Settings → Domains**, remove broken custom domains you are not using. The HTTP→HTTPS redirect in `frontend/vercel.json` targets the stable team hostname above.

## Naming Update

This repository has been updated to the Sulyap Lasalyano project identity.

If your local folder still uses the old project name, you can rename it manually:

```powershell
cd D:\projects
Rename-Item "<old-folder-name>" "sulyap-lasalyano"
```

## License

Academic project for DLSU-D. Institutional assets (datasets, trained weights, media) remain subject to school/team ownership and sharing restrictions.

