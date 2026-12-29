# Project Memory & Key Decisions

**Project:** Generative AI for Chemical Compound Discovery  
**Document Purpose:** Keep a clear record of important project facts, design choices, and technical decisions so anyone joining the project knows why things are built the way they are.

---

## 1. Project Identity

- **Official Project & App Name:** `Generative AI for Chemical Compound Discovery`
- **Core Purpose:** Propose novel chemical structures optimized simultaneously for:
  1. Target protein binding
  2. Synthetic accessibility
  3. ADMET properties
  4. Patent landscape considerations
- **Required Validation:** Verify candidates through **docking simulations** and **retrosynthetic analysis**.

---

## 2. Built-In Targets & Data

- **5 Curated Protein Targets:**
  - `EGFR` (`CHEMBL203`, PDB `1M17`, UniProt `P00533`)
  - `BRAF_V600E` (`CHEMBL5145`, PDB `3OG7`, UniProt `P15056`)
  - `SARS_COV2_MPRO` (`CHEMBL4523582`, PDB `6LU7`, UniProt `P0DTD1`)
  - `JAK2` (`CHEMBL2971`, PDB `3KRR`, UniProt `O60674`)
  - `CDK2` (`CHEMBL301`, PDB `1H1P`, UniProt `P24941`)
- **Custom Input:** Users can upload any `.csv` file (up to `1.4 MB`, max `250` valid rows) with `canonical_smiles` (or `smiles`) required, plus optional `molecule_chembl_id` (or `id`) and `pchembl_value` (or `pic50`, defaults to `7.0`). Extra columns are ignored. A simple-English guide is displayed both beneath the **Upload ChEMBL CSV File** button and inside the modal above the drop zone, and the **Enter & Run Discovery** button is pinned in a sticky footer.
- **Patent Reference Library:** 12 real-world reference kinase/protease drugs with patent numbers and assignees used to compute Tanimoto patent proximity.

---

## 3. Architecture & UX Decisions

1. **No Login / Account Gate:**  
   Login and admin account management were intentionally removed so users can open the workbench and start generating and validating compounds right away.
2. **Non-Overlapping Responsive Header (`1360px` Breakpoint):**  
   The five main views (`Discovery`, `Validation`, `Evaluation`, `Deep Research`, `Recent`) always stay horizontal. Below `1360px` they automatically drop into a clean second row below the header so **Recent** and **Light** never overlap; at `≥ 1360px` compact spacing and a truncating title keep all three zones separated. Only one workspace `PillNav` is mounted at a time.
3. **Snappy Controls & Lighter Rendering:**  
   `PillNav` and `Galaxy` are memoized with dependency-tracked effects (eliminating redundant per-render layout reflows), pill springs are faster, sticky header backdrop blur is reduced, WebGL2 `dpr` is capped, and animated SVG Gaussian blurs were removed from `LandingHero`.
4. **Back-Navigation Choice Popup & Empty-Start `localStorage`:**  
   New visitors always begin with an empty Recent history (`0` saved entries). Clicking **Let's Run Discovery** on direct/first visits launches Discovery immediately without seeding sample runs. The **New Discovery / Continue Discovery** popup appears **only** when the user returns to the 1st page via the **Back** button. All saved runs live privately in browser `localStorage`, with an inline **Clear my data** confirmation.
5. **Scrollable Modals with Pinned Footer (`OriginModal`):**  
   Modals cap at `max-h-[88vh]` with internal body scrolling and an optional sticky `footer` slot so action buttons like **Enter & Run Discovery** are always visible on shorter laptop screens.
6. **Clean Deep Research Output:**  
   The **Search Steps** panel and internal quota/model fallback notices are hidden from the UI (`timeline: []`). Transient Gemini `503`/`UNAVAILABLE` errors retry once automatically on the backend.
7. **Hex Palette Overrides for Browser Compatibility:**  
   Built CSS uses hex color overrides instead of `oklch()` so Chrome 109 and similar browsers render crisp, opaque cards and modals.
8. **Python Fallback Chemistry & Docking Mode:**  
   The Python engine automatically uses `RDKit`, `PyTorch`, and `AutoDock Vina` when available in the runtime environment. When those heavy native libraries are absent, it runs deterministic pure-Python cheminformatics, physics-informed docking energy estimation, and medicinal-chemistry retrosynthesis templates while surfacing a clear mode notice in the UI.
9. **Server-Side Secret Isolation:**  
   `GEMINI_API_KEY` is only ever read inside `server.ts` / `api/` on the backend; the browser never receives raw secrets. Internal workspace directories (including `docs/`, `python_pipeline/`, and `.env`) are blocked from direct HTTP serving.
