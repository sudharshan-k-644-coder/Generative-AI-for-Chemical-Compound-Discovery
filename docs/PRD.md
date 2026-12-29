# Product Requirements Document (PRD)

**Project Name:** Generative AI for Chemical Compound Discovery  
**Document Purpose:** Explain what this application does, why it exists, who it is for, and how its features work in plain, simple English.

---

## 1. What This App Does

**Generative AI for Chemical Compound Discovery** is a web-based chemistry workbench that helps researchers design and test new drug-like small molecules on a computer before spending time and money in a physical lab.

Instead of guessing one molecule at a time, the app uses a generative model to propose **novel chemical structures** (written as SMILES strings) and scores every molecule across **four core goals** at the same time:

1. **Target Protein Binding** — How strongly the molecule is expected to fit and attach to the target protein (for example, cancer or viral proteins).
2. **Synthetic Accessibility (SA)** — How easy or hard the molecule is to build step-by-step in a real chemistry lab.
3. **ADMET Properties** — Whether the molecule behaves safely and effectively in the human body (Absorption, Distribution, Metabolism, Excretion, and Toxicity).
4. **Patent Landscape Considerations** — How chemically unique the molecule is compared to already-patented drugs, helping researchers find fresh intellectual property.

Every top candidate is then double-checked through two built-in validation tools:
- **Docking Simulations** — Estimates how tightly the molecule sits inside the protein's active pocket and which amino acid residues it touches.
- **Retrosynthetic Analysis** — Works backward from the finished molecule to plan practical chemical reaction steps and starting ingredients.

---

## 2. Who It Is For

- **Medicinal Chemists & Drug Discovery Scientists** exploring new starting molecules ("lead compounds") for a biological target.
- **Computational Biology / Bioinformatics Students & Researchers** learning how generative AI, multi-objective optimization, docking, and retrosynthesis work together.
- **R&D Teams** screening custom target datasets exported from ChEMBL before running wet-lab experiments.

---

## 3. Core Features

### A. Discovery Tab (Generate & Optimize Molecules)
- **Built-In Protein Targets:** Ready-to-run profiles for `EGFR`, `BRAF_V600E`, `SARS_COV2_MPRO`, `JAK2`, and `CDK2`.
- **Upload ChEMBL CSV File:** Upload your own `.csv` file (up to **1.4 MB**, max **250 rows**) with a plain-English column guide shown right beneath the button and inside the upload popup (`canonical_smiles` or `smiles` required; `molecule_chembl_id`/`id` and `pchembl_value`/`pic50` optional, defaulting to `7.0` if blank; extra columns are safely ignored). Once uploaded, click the always-visible **Enter & Run Discovery** button at the bottom of the popup (or press `Enter` in Target Name) to start discovery on your dataset.
- **4-Objective Sliders & Presets:** Choose quick presets (*Balanced*, *Potency First*, *Easy Synthesis*, *Novel IP*) or adjust the importance weight of Binding, Synthetic Accessibility, ADMET, and Patent Novelty.
- **Run Discovery Button:** Generates a batch of molecules over multiple reinforcement-learning epochs, filters out unsafe structures, and ranks the best hits.
- **Molecule Inspector & Dossier:** View a clean 2D chemical structure drawing, 4-axis radar chart, Lipinski/Veber oral drug-likeness rules, toxicity flags (hERG & liver toxicity), and nearest patent comparison.
- **Exports:** Download results as a formatted **PDF Report**, **CSV Spreadsheet**, or **SDF (V2000)** chemical structure file.

### B. Validation Tab (Docking & Retrosynthesis)
- **Protein-Ligand Docking View:** Shows predicted binding energy ($\Delta G$ in kcal/mol), ligand efficiency, pose confidence, a 5-part energy breakdown (hydrogen bonds, hydrophobic contact, ring stacking, flexibility loss, desolvation cost), and protein pocket contacts.
- **Retrosynthetic Route Planner:** Breaks down each top candidate into clear reaction steps (such as amide coupling, Suzuki-Miyaura coupling, or Buchwald-Hartwig amination), estimated percent yields, reaction reagents, and commercial building blocks.

### C. Evaluation Tab (Model Quality & Charts)
- Checks whether generated molecules are chemically valid, unique, diverse, and novel.
- Displays optimization progress across training epochs, objective score distributions, and a scatter chart comparing binding strength vs. synthetic ease and patent novelty.

### D. Deep Research Tab (Literature & Patent Assistant)
- Connects to Google Gemini Deep Research on the backend to search scientific papers and patent records for a selected target or candidate molecule, displaying clean research summaries with clickable citations (and automatic retry on temporary service busy errors). Internal step logs and model/quota notices are hidden from the interface.

### E. Recent Tab (Saved History)
- Automatically stores discovery runs and deep research sessions privately in the user's browser (`localStorage` only — no shared database or account).
- **New Visitors Start Empty:** First-time users begin with an empty Recent search history until they run a discovery, upload a CSV, or submit a Deep Research query.
- **Returning via Back Button:** When a user returns to the 1st (landing) page using the **Back** button and clicks **Let's Run Discovery**, a popup lets them choose **New Discovery** (start fresh) or **Continue Discovery** (open their saved data on the Recent tab).
- Users can turn saving on/off or delete all saved data via an inline **Clear my data** confirmation in the Recent tab or **Privacy, Local Storage & AI Notice**.

---

## 4. Non-Functional Goals & Disclaimer

- **No Login Barrier:** Anyone can open the workbench and run discovery immediately without creating an account.
- **Safety Screening:** Structures matching controlled substances or acute toxins are automatically blocked and logged before appearing as ranked hits.
- **Scientific Notice:** All molecules, docking energies, and lab routes produced by the app are **computational predictions** and must be verified experimentally by qualified chemists before synthesis or biological testing.
