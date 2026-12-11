# Project Rules & Guidelines

**Project:** Generative AI for Chemical Compound Discovery  
**Document Purpose:** Simple rules that keep the science responsible, the software secure, and the code clean.

---

## 1. Scientific & Safety Rules

1. **Automatic Hazard Blocking:**  
   Every generated molecule must pass `safety_filter.py` before it can appear in ranked results or retrosynthesis plans. Structures matching controlled narcotics or acute toxins are automatically excluded and listed in the **Safety Exclusion Log**.
2. **Honest Fallback Disclosure:**  
   If full external libraries (like `RDKit` or `AutoDock Vina`) are not installed on the server, the app uses its built-in surrogate chemistry and docking scorers and clearly displays a notice in the Validation tab. It never pretends a surrogate score is a physical crystal-structure experiment.
3. **Computational Hypothesis Disclaimer:**  
   Every generated compound, predicted $pIC_{50}$, docking energy ($\Delta G$), ADMET check, and synthesis route is an in-silico hypothesis. Real laboratory synthesis and biological assays are always required before making or testing compounds.

---

## 2. Security & Privacy Rules

1. **No Secrets in Browser Code:**  
   API keys (such as `GEMINI_API_KEY`) must stay in server environment variables (`process.env`). Never put API keys inside `src/` or commit real secrets to files.
2. **Clean Inputs & Safe File Limits:**  
   Uploaded ChEMBL CSV files are limited in size (`1.4 MB` client / `1.5 MB` server, max `250` rows) and stripped of unsafe control characters. Numeric parameters (`epochs`, `batch_size`, `temperature`, `weights`) are strictly clamped to safe ranges.
3. **Protected Server Paths:**  
   Internal folders and files (`.env`, `.git`, `python_pipeline/`, `server.ts`, `docs/`, `metadata.json`) are blocked from direct HTTP download in `server.ts`.
4. **CORS, Rate Limiting & Headers:**  
   API routes use rate limits, strict same-origin/trusted-origin CORS rules, Content Security Policy headers, and clean JSON error responses with no internal stack traces.
5. **User Control Over Local Storage:**  
   Users can turn off browser history saving or delete all saved runs in one click inside **Privacy, Local Storage & AI Notice**.
6. **No Login Gate:**  
   All workspace features are directly accessible without login forms or user accounts.

---

## 3. UI & Engineering Rules

1. **Simple, Clear Language:**  
   Keep labels, descriptions, and documentation easy for scientists and students to understand.
2. **Always Visible Horizontal Tabs:**  
   The five main workspace tabs (`Discovery`, `Validation`, `Evaluation`, `Deep Research`, `Recent`) remain in a horizontal row across desktop and smaller screens.
3. **Theme Discipline:**  
   Support **Light**, **Dark**, and **Reading** modes cleanly, with the interactive Galaxy starfield animation shown **only** in Dark mode.
4. **Type Safety & Clean Builds:**  
   Keep TypeScript (`npm run lint`) and production builds (`npm run build`) passing with zero errors after every change.
