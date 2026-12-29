# System Architecture

**Project:** Generative AI for Chemical Compound Discovery  
**Document Purpose:** Explain how the app's screens, web server, and Python chemistry engine connect and work together in simple English.

---

## 1. High-Level Overview

The application has three main parts working together:

1. **Frontend (Browser UI — React + Vite + Tailwind CSS):**  
   What the user sees and clicks: sliders, target selectors, 2D molecule drawings, validation charts, PDF/CSV/SDF downloads, and Light / Dark / Reading themes.
2. **Backend Web Server (Node.js + Express — `server.ts`):**  
   Acts as a safe traffic controller on port `3000`. It checks all user inputs, enforces rate limits, keeps API secrets hidden on the server, launches the Python chemistry engine, and talks to Google Gemini Deep Research when requested.
3. **Python Chemistry Engine (`python_pipeline/`):**  
   Does the actual science: trains/samples the generative molecule model, optimizes the 4 objectives, screens out hazardous compounds, runs docking simulations, and plans retrosynthetic routes.

```text
+-------------------------------------------------------------------+
|                   User's Web Browser (React UI)                   |
|  Discovery | Validation | Evaluation | Deep Research | Recent     |
+---------------------------------+---------------------------------+
                                  | HTTP (/api/*)
                                  v
+-------------------------------------------------------------------+
|               Node.js Express Server (server.ts)                  |
|  - Input validation & CSV size checks                             |
|  - Rate limiting & security headers                               |
|  - Keeps GEMINI_API_KEY private on server                         |
+----------------+---------------------------------+----------------+
                 | Spawns python3                  | HTTPS (Server-only)
                 v                                 v
+---------------------------------+   +-----------------------------+
|  Python Chemistry Pipeline      |   | Google Gemini Deep Research |
|  python_pipeline/               |   | (Scientific & Patent Agent) |
|  1. Load target / ChEMBL CSV    |   +-----------------------------+
|  2. Generate novel SMILES       |
|  3. Score 4 objectives + RL     |
|  4. Block toxins / narcotics    |
|  5. Run docking & retrosynthesis|
|  6. Return ranked JSON + exports|
+---------------------------------+
```

---

## 2. Folder & File Guide

### Frontend (`src/`)
- `src/App.tsx`: Main workspace controller, responsive non-overlapping header (`1360px` breakpoint via `useIsWideHeader`), Discovery tab, custom ChEMBL CSV upload modal with plain-English guide & pinned **Enter & Run Discovery** button, candidate inspector, and footer privacy controls.
- `src/components/LandingHero.tsx`: First-page hero view with lightweight WebGL2 backdrop and **New Discovery / Continue Discovery** dialog triggered strictly when returning via the **Back** button.
- `src/components/OriginModal.tsx`: Origin-anchored modal constrained to `max-h-[88vh]` with a scrollable body and optional sticky `footer` so action buttons remain visible on every screen height.
- `src/components/ValidationView.tsx`: Docking energy breakdown, protein pocket residue contacts, and step-by-step retrosynthesis route cards.
- `src/components/EvaluationView.tsx`: Model quality metrics (validity, uniqueness, diversity, novelty) and training charts.
- `src/components/ResearchPanel.tsx`: Deep Research prompt runner and citation viewer (clean output without internal search-step logs or quota notices).
- `src/components/RecentHistoryPanel.tsx`: Saved discovery and research runs stored privately in browser `localStorage` (starts empty for new users; includes inline **Clear my data** confirmation).
- `src/components/MoleculeSvg.tsx`: Draws clean 2D chemical structure diagrams directly from SMILES strings.
- `src/components/Galaxy.tsx`: Memoized WebGL2 starfield animation (`dpr` capped for smooth frame rates) shown on the landing page and Dark mode.
- `src/components/PillNav.tsx`: Memoized horizontal navigation tabs and theme switcher with fast spring transitions and dependency-guarded layout measurement.
- `src/engine/discoveryEngine.ts`: Client/serverless TypeScript discovery engine and `parseCustomChemblCsv` parser (`canonical_smiles`/`smiles` required, optional `molecule_chembl_id`/`id` and `pchembl_value`/`pic50`, max 250 rows).
- `src/utils/localStorageStore.ts`: Browser-only `localStorage` persistence, consent toggle, CSV validation (`MAX_CLIENT_CSV_BYTES = 1.4 MB`), and input sanitization.
- `src/utils/pdfExporter.ts`: Builds multi-page A4 landscape PDF discovery reports with vector 2D structures.

### Backend (`server.ts` & `api/`)
- `GET /api/targets`: Returns the 5 built-in protein targets (`EGFR`, `BRAF_V600E`, `SARS_COV2_MPRO`, `JAK2`, `CDK2`).
- `POST /api/discover`: Validates target/CSV inputs and runs compound discovery (`python3 -m python_pipeline.app --action run` on Node server, or serverless `api/discover.ts`).
- `POST /api/research` & `GET /api/research/:id`: Starts and polls Gemini Deep Research jobs without exposing API keys to the browser, with automatic retry on transient `503`/`UNAVAILABLE` errors and empty internal `timeline`.

### Python Chemistry Pipeline (`python_pipeline/`)
- `app.py`: Entry point that receives settings JSON from `server.ts` and returns ranked candidates, validation data, evaluation stats, and CSV/SDF exports.
- `data_loader.py`: Holds the 5 curated ChEMBL target datasets, patent reference library, and custom CSV parser.
- `generator.py`: Generates novel SMILES using a SMILES Variational Autoencoder (`SMILESVAEModel` when PyTorch is available) and latent-guided fragment policy sampling.
- `optimizer.py`: Runs multi-objective reinforcement learning (REINFORCE policy updates) and marks Pareto-optimal molecules.
- `property_predictor.py`: Scores the **4 optimization goals**:
  1. Target Protein Binding (`predict_binding_affinity`)
  2. Synthetic Accessibility (`predict_synthetic_accessibility`)
  3. ADMET Safety & Oral Rules (`predict_admet`)
  4. Patent Landscape Novelty (`predict_patent_novelty`)
- `safety_filter.py`: Automatically blocks controlled substances and acute toxins before ranking.
- `docking.py`: Runs docking validation (AutoDock Vina + RDKit if installed, or physics-informed cavity surrogate scoring otherwise).
- `retrosynthesis.py`: Plans multi-step synthesis routes (RDKit BRICS / medicinal-chemistry disconnection templates).
- `evaluation.py`: Computes validity, uniqueness, internal diversity, and patent-novelty rates.
- `exporter.py`: Formats candidate tables into CSV and V2000 SDF files.
