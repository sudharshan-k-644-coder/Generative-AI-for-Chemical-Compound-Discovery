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
- **Custom Input:** Users can upload any ChEMBL-formatted CSV containing `canonical_smiles` (plus optional `molecule_chembl_id` and `pchembl_value`, up to 250 valid rows per run).
- **Patent Reference Library:** 12 real-world reference kinase/protease drugs with patent numbers and assignees used to compute Tanimoto patent proximity.

---

## 3. Architecture & UX Decisions

1. **No Login / Account Gate:**  
   Login and admin account management were intentionally removed so users can open the workbench and start generating and validating compounds right away.
2. **Horizontal Tab Navigation:**  
   The five main views (`Discovery`, `Validation`, `Evaluation`, `Deep Research`, `Recent`) always stay in a horizontal bar rather than collapsing into a hamburger menu.
3. **Dark-Mode-Only Galaxy Background:**  
   The WebGL2 animated starfield (`Galaxy.tsx`) is enabled exclusively when the user selects **Dark** theme, keeping **Light** and **Reading** themes clean and crisp.
4. **Python Fallback Chemistry & Docking Mode:**  
   The Python engine automatically uses `RDKit`, `PyTorch`, and `AutoDock Vina` when available in the runtime environment. When those heavy native libraries are absent, it runs deterministic pure-Python cheminformatics, physics-informed docking energy estimation, and medicinal-chemistry retrosynthesis templates while surfacing a clear mode notice in the UI.
5. **Server-Side Secret Isolation:**  
   `GEMINI_API_KEY` is only ever read inside `server.ts` on the backend; the browser never receives raw secrets. Internal workspace directories (including `docs/`, `python_pipeline/`, and `.env`) are blocked from direct HTTP serving.
6. **Local Browser History Keys:**  
   Recent discovery and research runs are saved locally in the browser (controlled by a user toggle in the Privacy modal). Existing storage key names were kept stable so users do not lose previously saved runs when the app name updated.
