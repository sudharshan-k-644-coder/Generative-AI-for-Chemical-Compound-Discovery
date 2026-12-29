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
5. **User Control Over Local Storage (`localStorage` Only):**  
   All history, custom CSV drafts, and preferences stay exclusively in the user's browser (no shared database). New users start with an empty Recent history, and users can toggle saving off or delete all saved data via an inline **Clear my data** confirmation (never `window.alert`/`confirm`/`open`).
6. **No Login Gate:**  
   All workspace features are directly accessible without login forms or user accounts.

---

## 3. UI & Engineering Rules

1. **Simple, Clear Language:**  
   Keep labels, descriptions, and documentation easy for scientists and students to understand.
2. **Non-Overlapping Horizontal Tabs:**  
   The five main workspace tabs (`Discovery`, `Validation`, `Evaluation`, `Deep Research`, `Recent`) remain horizontal without overlapping the title or theme switcher — single compact row at `≥ 1360px` and a dedicated scrollable second row below `1360px` (only one nav mounted at a time).
3. **Scrollable Modals with Pinned Actions:**  
   Popup modals (`OriginModal`) must stay within the viewport (`max-h-[88vh]`), scroll their body content internally, and pin primary action buttons (such as **Enter & Run Discovery**) in a sticky footer so they are never cut off on shorter screens.
4. **Theme & Browser Compatibility Discipline:**  
   Support **Light**, **Dark**, and **Reading** modes cleanly using hex color overrides (avoiding `oklch()` in built CSS so older Chrome versions render solid surfaces reliably). Keep background animations lightweight and memoized.
5. **Type Safety & Clean Builds:**  
   Keep TypeScript (`npm run lint`) and production builds (`npm run build`) passing with zero errors after every change.
