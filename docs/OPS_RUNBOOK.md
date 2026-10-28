# Ops runbook — handover (no laptop dependency)

Visitors use the hosted hall. Catalog changes are commits to this repository.

## Roles

| Role | Tools |
|------|--------|
| Curator / admin | Local hall → `/curator`, then git commit and push |
| ML operator | Training machine or CI + `ml/scripts/train_and_deploy.py` |
| Platform owner | Vercel project for `hall/` |

## Add or edit an artifact

1. On a machine with the repo, run `npm run dev:hall`.
2. Open `http://127.0.0.1:8765/curator`.
3. Edit the record and, if needed, replace its image. 3D files are added under `hall/models/catalog/{CODE}.glb`, then `node hall/scripts/build-sw.mjs`.
4. Save the catalog file.
5. Commit `hall/public/data/catalog.json`, any new image, and the service worker if the shell changed. Push to publish.

## Add or edit a president

1. On the local hall `/curator`, choose the president, edit the fields, and save the catalog file.
2. Commit and push.

## Bulk import (occasional)

The workbook importer below still targets the old FastAPI database. It does not update `hall/public/data/catalog.json`.

1. Place workbook/CSV in `data/imports/` (or any path).
2. On a machine with `DATABASE_URL` pointing at Supabase:

```powershell
cd backend
python scripts/import_memorabilia_xlsb.py --path ..\data\imports\file.xlsx
```

Prefer `.xlsx`/`.csv` for portability. `.xlsb` needs Excel COM on Windows.

## Live Scan model update (iterative)

1. Ensure catalog `id_code` values match training class names.
2. After retraining, deploy ONNX + training-order labels: `python ml/scripts/deploy_model.py --onnx <path>` (do not overwrite Live Scan `labels.txt` from the catalog)
3. Train/deploy: `python ml/scripts/train_and_deploy.py` (see `ml/README.md`)
4. Commit/deploy updated `frontend/public/models/` (ONNX + `labels.txt`) with the Next.js app.

Catalog rows can exist before the next train cycle; browse works immediately; scan catches up after deploy.

## Secrets ownership

Keep these in the org dashboards (not personal laptops only):

- Supabase DB password / URI
- Render `JWT_SECRET_KEY`, `ADMIN_SEED_PASSWORD`, `LLM_*`
- Vercel `NEXT_PUBLIC_API_BASE_URL`

Rotate curator password after handover. Never commit `.env` files.

## Incident basics

| Symptom | Check |
|---------|--------|
| Blank browse / empty catalog | Render logs; Supabase `DATABASE_URL`; migrations `001`+`003` applied |
| Login works locally, fails on Vercel | `FRONTEND_ORIGINS` must include `https://sulyap-lasalyano.vercel.app` (hall proxies `/curator`); `COOKIE_SAMESITE=none`, `COOKIE_SECURE=true`, HTTPS API URL |
| CSRF / 403 on save | Session cookie present; CSRF cookie + header; origin allowlist |
| Photos/models missing after Render deploy | Photos: set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` and confirm `image_url` is an https Storage URL (`python scripts/upload_catalog_photos.py`). Visitor 3D: `hall/models/catalog` on Vercel. Do not re-upload GLBs to Storage. |
| Scan wrong / no class | `labels.txt` must match ONNX class order (`ml/weights/classes.txt`); never replace with sorted catalog codes; bump `MODEL_ASSET_VERSION` / redeploy Next |

Full deploy steps: [DEPLOYMENT.md](./DEPLOYMENT.md).
