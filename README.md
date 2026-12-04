<div align="center">

# 🔭 Sulyap Lasalyano

### A web-based augmented reality guide to the Presidents' Memorabilia Collection

**Point your phone at a piece of DLSU-D history, and it tells you its story.**

[![Live site](https://img.shields.io/badge/Live_site-sulyap--lasalyano.vercel.app-0B6E4F?style=for-the-badge)](https://sulyap-lasalyano.vercel.app)
![YOLOv8](https://img.shields.io/badge/YOLOv8-111F68?style=for-the-badge)
![ONNX](https://img.shields.io/badge/ONNX_Runtime_Web-005CED?style=for-the-badge&logo=onnx&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)

*Undergraduate thesis · BS Computer Science, Intelligent Systems track · De La Salle University – Dasmariñas · **Successfully defended, November 2026***

</div>

---

## What it is

The **Presidents' Memorabilia Collection** at the **Aklatang Emilio Aguinaldo – Information Resource Center (AEA-IRC)** holds objects from the university's former presidents. Static displays and printed labels can't tell their full story, so many visitors walk past them.

**Sulyap Lasalyano** ("a Lasallian glimpse") turns any phone into a museum guide. There's no app to install:

1. Open the site in a phone browser and point the camera at an object.
2. A **YOLOv8 model running on the phone itself** (through ONNX Runtime Web) recognizes which of the **147 memorabilia items** it is.
3. An **augmented reality overlay** (Three.js, drawn over the live camera view) shows its 3D model, history and photos, in the visitor's chosen language, with text-to-speech.
4. A **3D knowledge graph** shows how the objects, presidents and events are connected.

It works offline after the first visit: pages, catalog text and images are cached, and 3D models are cached the first time they're viewed.

## Results

The system was tested in the gallery by **50 members of the DLSU-D community** (38 students, 9 staff and 3 faculty), who used it on their own Android and iOS phones.

**Recognition model** (YOLOv8, 147 classes, on test images the model never saw during training)

| Metric | Validation | Test |
|---|---:|---:|
| Top-1 accuracy (image level) | 97.7% | **97.1%** |
| Detection accuracy (TP / (TP + FP + FN)) | 90.8% | **90.3%** |
| Precision | 96.6% | **95.7%** |
| Recall | 93.8% | **94.2%** |
| F1-score | 95.2% | **94.9%** |
| mAP@0.5 | 95.8% | **95.8%** |
| mAP@0.5:0.95 | 92.6% | **92.0%** |

The objective was at least 85% accuracy, and every test metric is above 90%. Test and validation results differ by less than 1 percentage point, which shows the model generalizes rather than memorizing. Out of 496 real items in the test set, it found 467 and made only 21 wrong detections.

**Visitor evaluation** (ISO/IEC 25010 quality model, 5-point scale)

| | Mean rating |
|---|---:|
| Interest and awareness **before** using the system | 4.21 |
| Interest and awareness **after** using the system | **4.70** |
| Functional suitability · performance · compatibility | 4.64 · 4.56 · 4.70 |
| Usability (interaction capability) · reliability · flexibility | 4.70 · 4.67 · 4.74 |
| Security and data privacy · safety | 4.73 · 4.73 |

Visitors strongly agreed with every quality characteristic. The System Usability Scale (SUS) score was 63.65. That is lower than the 4.70 usability rating, partly because some respondents misread the negatively worded SUS statements, and it's the main area marked for further study.

## Features

- **Live Scan:** on-device recognition in the browser; camera images never leave the phone.
- **AR overlay:** 3D model, history and photos anchored over the detected object.
- **Browse by president:** the full catalog without needing the camera.
- **3D knowledge graph:** objects, presidents and their connections, built with 3d-force-graph (Three.js + a D3 force layout).
- **Several languages** with text-to-speech, switchable without losing your place.
- **Installable and offline-ready** (PWA).
- **Curator Desk:** library staff can edit catalog entries, photos and 3D models.

## Built with

| Part | Technology |
|---|---|
| Recognition | Ultralytics YOLOv8 (transfer learning + data augmentation, trained with Roboflow), exported to ONNX, run in the browser with ONNX Runtime Web |
| Augmented reality and 3D | Three.js over the live camera feed |
| Knowledge graph | 3d-force-graph (Three.js + D3 force layout) |
| Public site | Static museum hall (`hall/`), deployed on Vercel |
| Curator Desk and API | Next.js, FastAPI, PostgreSQL (Supabase) |

## Project structure

```text
sulyap-lasalyano/
├── hall/        The public museum site: Live Scan, AR, browse, knowledge graph, curator page
├── frontend/    Curator Desk (Next.js), for library staff
├── backend/     FastAPI service: catalog sync and photo uploads
├── supabase/    Database schema and catalog seed
├── ml/          YOLOv8 training scripts, exports and evaluation
└── docs/        Deployment, operations and Supabase setup guides
```

## Run it locally

You need Node.js and Python 3.10 or newer.

```bash
git clone https://github.com/gecapistrano/sulyap-lasalyano.git
cd sulyap-lasalyano
npm install
npm run dev
```

- Museum site: http://127.0.0.1:8765/
- API docs: http://127.0.0.1:8000/docs
- Curator Desk: http://127.0.0.1:8765/curator

Use `npm run dev` rather than a plain static server, so the ONNX and WebAssembly files are served with the right types. To run the backend on its own:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Environment settings go in `backend/.env` and `frontend/.env.local`. See [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md), [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) and [`docs/OPS_RUNBOOK.md`](docs/OPS_RUNBOOK.md).

## Future work

From the thesis recommendations:

- More photos per object (different lighting, angles and partial blocking), and a per-item error analysis.
- Faster first load: smaller 3D and recognition models, and a clearer offline-download option.
- A follow-up usability study with a pilot-tested questionnaire.
- A larger, more balanced group of respondents with a comparison group, and a longer-term look at visits and recall.
- More languages checked by native speakers, and better text-to-speech voices.
- A richer knowledge graph, including events and how facts change over time.
- Accessibility testing with screen readers, and part-by-part 3D explanations of objects.
- Bringing the system to other AEA-IRC and university collections.

## Team

| | |
|---|---|
| **Justine Nicol D. Lagajino** | Researcher |
| **Jose Uriel V. Ricafrente** | Researcher |
| **Gem Erien A. Capistrano** | Researcher |
| **Ms. Tita R. Herradura** | Thesis adviser |

In partnership with the **Aklatang Emilio Aguinaldo – Information Resource Center**, De La Salle University – Dasmariñas.

## License

Academic project for DLSU-D. The code is shared for learning and reference. The memorabilia images, dataset, trained weights, 3D models and historical content belong to DLSU-D and the AEA-IRC and may not be reused without their permission.
