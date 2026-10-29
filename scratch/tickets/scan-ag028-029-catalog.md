# scan-ag028-029-catalog
Ticket: 1-3
Done: Scan class AG028-029 resolves to published catalog text and the paired 3D model.
Look: backend/app/services/id_codes.py, backend/app/routers/catalog.py, hall/scripts/catalog-models.js, hall/scripts/13-scan.js
Red: python -m unittest tests.test_id_codes
Status: closed
Models: 139 compressed GLBs from D:\STORAGE\Downloads\3D MODELS vendored to hall/models/catalog and backend/uploads/models (2026-10-27). RDI005 has a GLB and no catalog row.
