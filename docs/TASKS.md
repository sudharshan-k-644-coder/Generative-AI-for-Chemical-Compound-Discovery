# Project Tasks & Roadmap

**Project:** Generative AI for Chemical Compound Discovery  
**Document Purpose:** Track completed capabilities and potential next improvements in plain English.

---

## Completed Features

- [x] **Multi-Objective Generative Discovery Engine**
  - Proposes novel drug-like SMILES compounds using a SMILES-VAE / latent fragment generator and reinforcement-learning policy updates.
  - Automatically identifies Pareto-optimal candidates (no single goal can improve without trading off another).
- [x] **All 4 Core Optimization Objectives**
  - [x] **1. Target Protein Binding:** Predicts $pIC_{50}$, $K_d$ (nM), and binding pocket fit.
  - [x] **2. Synthetic Accessibility:** Computes SA Score (1 = very easy to 10 = very hard) and complexity class.
  - [x] **3. ADMET Properties:** Evaluates Lipinski Rule of 5, Veber oral bioavailability, QED score, hERG heart risk, liver toxicity (DILI), and structural alerts.
  - [x] **4. Patent Landscape Considerations:** Checks Tanimoto chemical similarity against known patented reference drugs and flags Novel Scaffold vs. Patent Overlap.
- [x] **Validation Workflows**
  - [x] **Docking Simulations:** Calculates binding free energy ($\Delta G$), ligand efficiency, pose RMSD, 5-term energy breakdown, and active-site residue contacts.
  - [x] **Retrosynthetic Analysis:** Plans reaction steps, reagents, estimated yields, and commercial building blocks.
- [x] **Safety Screening**
  - Automatically blocks controlled substances and acute toxins and records them in the Safety Exclusion Log.
- [x] **Custom Data & Exports**
  - [x] Upload custom ChEMBL bioactivity CSV files via drag-and-drop or text editor.
  - [x] Plain-English CSV column guide shown both beneath the **Upload ChEMBL CSV File** button and inside the upload popup (`canonical_smiles`/`smiles` required; `molecule_chembl_id`/`id` and `pchembl_value`/`pic50` optional).
  - [x] Viewport-safe scrollable upload popup (`OriginModal`) with a permanently visible pinned **Enter & Run Discovery** button (plus `Enter` key submit in Target Name).
  - [x] Export discovery reports as PDF (with 2D molecule drawings), CSV, and SDF (V2000).
- [x] **Workspace UX, Themes & Performance**
  - [x] Non-overlapping horizontal navigation tabs (`Discovery`, `Validation`, `Evaluation`, `Deep Research`, `Recent`): single compact row at `≥ 1360px` and dedicated second row below `1360px`.
  - [x] Faster, smoother button and tab interactions (memoized `PillNav` and `Galaxy`, dependency-guarded layout measurements, snappier pill springs, lighter sticky header blur, removed animated SVG blur filters).
  - [x] Light, Dark (with interactive Galaxy animation), and Reading themes using hex color overrides (zero `oklch()` in built CSS for older Chrome compatibility).
  - [x] Deep Research tab powered by server-side Gemini Deep Research with clean output (Search Steps and internal quota/model notices removed) and automatic retry on transient `503` errors.
  - [x] `localStorage`-only persistence starting empty for new visitors, plus inline **Clear my data** confirmation.
  - [x] Back-navigation **New Discovery** vs. **Continue Discovery** choice popup on the landing page (triggered strictly when returning via the **Back** button).
  - [x] Login/account barrier removed for instant access.
- [x] **Security Hardening**
  - Server-side API key protection, rate limiting, strict CORS, security headers, CSV/input sanitization, and blocked internal file paths.
- [x] **Project Documentation (`docs/`)**
  - Plain-English `PRD.md`, `ARCHITECTURE.md`, `RULES.md`, `DESIGN.md`, `TASKS.md`, and `MEMORY.md`.

---

## Optional Future Enhancements

- [ ] **Full Local RDKit + AutoDock Vina Environment:** Install native `rdkit`, `torch`, and `vina` packages in a dedicated scientific container to run full 3D conformer docking instead of the fast surrogate cavity scorer.
- [ ] **3D Interactive Protein Pocket Viewer:** Add a browser WebGL molecular viewer (e.g., 3Dmol.js) inside the Validation tab to inspect 3D ligand poses inside PDB crystal structures.
- [ ] **Multi-Target Selectivity Panel:** Score each candidate against off-target kinases at the same time to minimize side effects.
- [ ] **Direct ChEMBL / PubChem API Lookup:** Allow searching target IDs directly from public databases in addition to curated targets and CSV uploads.
