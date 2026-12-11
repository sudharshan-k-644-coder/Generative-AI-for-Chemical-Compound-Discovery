# Design Guide

**Project:** Generative AI for Chemical Compound Discovery  
**Document Purpose:** Explain the visual layout, colors, buttons, themes, and interactive elements of the app in plain English.

---

## 1. Visual Style & Layout Philosophy

The interface is designed to feel like a clean, modern scientific workbench rather than a cluttered dashboard:

- **Top Navigation Bar (3 Zones):**
  - **Left:** Project title (**Generative AI for Chemical Compound Discovery**), clickable to return to Discovery.
  - **Center:** Horizontal navigation pills for switching between **Discovery**, **Validation**, **Evaluation**, **Deep Research**, and **Recent**. On narrower screens, the horizontal row remains cleanly scrollable just below the header so all 5 buttons stay visible.
  - **Right:** Theme selector (**Light**, **Dark**, **Reading**).
- **Asymmetric Discovery Workspace:**
  - **Left Column (`350px` on desktop):** Prominent cyan **Run Discovery** action button right at the top, followed by **Target & Policy Controls** (protein target selector, quick presets, the 4 objective sliders, and RL sampling settings).
  - **Right Stage:** 4 concise KPI cards, filter & export bar (PDF / CSV / SDF), ranked molecule table, 2D chemical structure + 4-axis radar inspector, and Safety Exclusion Log.

---

## 2. Color Themes (Light, Dark, Reading)

1. **Light Mode (Default):**  
   Crisp laboratory white cards (`#FFFFFF`) over soft cool-slate background with high-contrast navy text and electric blue (`#2563EB`) accents.
2. **Dark Mode:**  
   Deep space-slate surfaces paired with the subtle **WebGL2 Galaxy starfield background animation** (rendered exclusively in Dark mode so Light and Reading modes stay distraction-free) and cyan (`#06B6D4` / `#22D3EE`) highlights.
3. **Reading Mode:**  
   Warm paper-sepia palette (`#FBF6EC` / `#F3EADA`) with warm dark-brown ink and amber accents to reduce eye strain during long review sessions.

---

## 3. Key Signature Components

- **Run Discovery Button:** High-visibility cyan (`#06B6D4`) primary call-to-action button positioned directly above the parameter controls.
- **Upload ChEMBL CSV File Button:** Emerald button in the top target header card that opens an origin-anchored upload modal supporting drag-and-drop or direct CSV editing.
- **2D Molecule Viewer (`MoleculeSvg`):** Renders benzene rings, double/triple bonds, and color-coded atoms (Nitrogen in blue, Oxygen in red, Sulfur in amber, Halogens in green) over a subtle dot-grid lab canvas.
- **4-Axis Calibration Radar:** Visually shows how balanced a selected molecule is across **Target Binding**, **Synthetic Ease**, **ADMET Safety**, and **Patent Novelty**.
- **Gesture-Friendly Dossier Drawer (`FluidSheet`):** Slides up cleanly so users can inspect full chemical metrics side-by-side without losing their place in the candidate list.

---

## 4. Typography & Readability

- **Headings:** `Plus Jakarta Sans` for friendly, crisp titles.
- **Body Text:** `IBM Plex Sans` for clear multi-line readability.
- **Chemical Numbers & SMILES:** `IBM Plex Mono` with tabular numbers so tables and metrics line up neatly.
