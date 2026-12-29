# Design Guide

**Project:** Generative AI for Chemical Compound Discovery  
**Document Purpose:** Explain the visual layout, colors, buttons, themes, and interactive elements of the app in plain English.

---

## 1. Visual Style & Layout Philosophy

The interface is designed to feel like a clean, modern scientific workbench rather than a cluttered dashboard:

- **Top Navigation Bar (Strictly Non-Overlapping Responsive Layout):**
  - **Wide Screens (`≥ 1360px`):** Single compact row with 3 balanced zones — **Left:** Back/Forward buttons + truncating project title (**Generative AI for Chemical Compound Discovery**); **Center:** horizontal navigation pills (**Discovery**, **Validation**, **Evaluation**, **Deep Research**, **Recent**); **Right:** theme selector (**Light**, **Dark**, **Reading**).
  - **Laptops, Tablets & Mobile (`< 1360px`):** The workspace navigation bar automatically moves onto a dedicated centered, horizontally scrollable second row below the header so **Recent** and **Light** never overlap (only one workspace nav is mounted at a time).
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

- **Landing Hero & Back-Navigation Choice Popup (`LandingHero`):** Entry screen featuring **Let's Run Discovery**. Direct first visits enter the workspace cleanly with an empty history; returning via the **Back** button and clicking **Let's Run Discovery** opens a choice popup (**New Discovery** vs. **Continue Discovery**).
- **Run Discovery Button:** High-visibility cyan (`#06B6D4`) primary call-to-action button positioned directly above the parameter controls.
- **Upload ChEMBL CSV File Button & Modal (`OriginModal`):** Emerald button in the top target header card with a quick one-line required/optional column hint underneath. Clicking it opens a viewport-safe (`max-h-[88vh]`) scrollable modal containing a plain-English **What should be in your CSV file?** guide, drag-and-drop file upload, Target Name input (`Enter` submits), CSV preview/edit box, and a permanently visible pinned footer with the **Enter & Run Discovery** button.
- **2D Molecule Viewer (`MoleculeSvg`):** Renders benzene rings, double/triple bonds, and color-coded atoms (Nitrogen in blue, Oxygen in red, Sulfur in amber, Halogens in green) over a subtle dot-grid lab canvas.
- **4-Axis Calibration Radar:** Visually shows how balanced a selected molecule is across **Target Binding**, **Synthetic Ease**, **ADMET Safety**, and **Patent Novelty**.
- **Gesture-Friendly Dossier Drawer (`FluidSheet`):** Slides up cleanly so users can inspect full chemical metrics side-by-side without losing their place in the candidate list.
- **Responsive Feel & Performance:** Snappy pill spring animations, memoized `PillNav` and `Galaxy` components (avoiding redundant reflows), lighter sticky header blur, capped WebGL2 pixel ratio, and removal of per-frame animated SVG Gaussian blur filters.

---

## 4. Typography & Readability

- **Headings:** `Plus Jakarta Sans` for friendly, crisp titles.
- **Body Text:** `IBM Plex Sans` for clear multi-line readability.
- **Chemical Numbers & SMILES:** `IBM Plex Mono` with tabular numbers so tables and metrics line up neatly.
