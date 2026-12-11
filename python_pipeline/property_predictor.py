"""
Multi-criteria molecular property prediction layer:
  1. Target protein binding affinity (QSAR / pharmacophore + active-ligand Tanimoto kernel)
  2. Synthetic accessibility (Ertl-style fragment/ring/chiral SA score, 1.0-10.0)
  3. ADMET properties (Lipinski Ro5, Veber, QED, hERG risk, Hepatotoxicity / PAINS alerts)
  4. Patent landscape novelty (Morgan Tanimoto search vs. PATENT_REFERENCE_LIBRARY)
"""

from __future__ import annotations

import math
from typing import Dict, List

from .chem_utils import compute_descriptors, tanimoto_similarity
from .data_loader import PATENT_REFERENCE_LIBRARY, TargetProfile


def predict_binding_affinity(smiles: str, desc: Dict[str, object], target: TargetProfile) -> Dict[str, object]:
    """
    Predict target binding affinity using a hybrid QSAR + Tanimoto-similarity
    pharmacophore model calibrated to the target's ChEMBL bioactivity dataset.
    """
    weighted_pchembl = 0.0
    sim_sum = 0.0
    max_sim = 0.0
    nearest_chembl_id = ""

    for rec in target.bioactivity_records:
        sim = tanimoto_similarity(smiles, rec.canonical_smiles)
        if sim > max_sim:
            max_sim = sim
            nearest_chembl_id = rec.molecule_chembl_id
        weight = math.exp(5.0 * sim) - 1.0
        if weight > 0:
            weighted_pchembl += weight * rec.pchembl_value
            sim_sum += weight

    base_pchembl = (weighted_pchembl / sim_sum) if sim_sum > 0.05 else 6.1

    # Pharmacophore & pocket complementarity adjustments
    mw = float(desc["mw"])
    clogp = float(desc["clogp"])
    tpsa = float(desc["tpsa"])
    hbd = int(desc["hbd"])
    hba = int(desc["hba"])
    arom_rings = int(desc["aromatic_rings"])

    mw_fit = math.exp(-0.5 * ((mw - target.ideal_mw) / 85.0) ** 2)
    logp_fit = math.exp(-0.5 * ((clogp - target.ideal_clogp) / 1.4) ** 2)
    tpsa_fit = math.exp(-0.5 * ((tpsa - target.ideal_tpsa) / 32.0) ** 2)
    hbond_fit = 1.0 if (hbd >= target.min_hbd and hba >= target.min_hba) else 0.72
    arom_fit = 1.0 if 2 <= arom_rings <= 4 else 0.80

    pocket_score = 0.30 * mw_fit + 0.25 * logp_fit + 0.20 * tpsa_fit + 0.15 * hbond_fit + 0.10 * arom_fit

    # Scaffold match bonus
    scaffold_hits = sum(1 for scaf in target.key_scaffolds if scaf[:6] in smiles)
    scaffold_bonus = min(0.55, 0.25 * scaffold_hits)

    predicted_pic50 = max(
        4.5,
        min(9.9, 0.55 * base_pchembl + 3.4 * pocket_score + scaffold_bonus),
    )
    predicted_kd_nm = round(10 ** (9.0 - predicted_pic50), 2)
    # Normalized [0, 1] score where pIC50 5.0 -> 0.15, 9.0 -> 0.95
    binding_score = round(max(0.05, min(0.99, (predicted_pic50 - 4.2) / 5.3)), 4)

    return {
        "binding_score": binding_score,
        "predicted_pic50": round(predicted_pic50, 2),
        "predicted_kd_nm": predicted_kd_nm,
        "pocket_complementarity": round(pocket_score, 3),
        "max_active_similarity": round(max_sim, 3),
        "nearest_active_id": nearest_chembl_id,
    }


def predict_synthetic_accessibility(smiles: str, desc: Dict[str, object]) -> Dict[str, object]:
    """
    Ertl & Schuffenhauer-inspired Synthetic Accessibility (SA) Score [1.0 = easy, 10.0 = very hard].
    Combines molecular size, ring complexity, stereocenter count, and rare functional motifs.
    """
    heavy = int(desc["heavy_atoms"])
    rings = int(desc["ring_count"])
    rot_bonds = int(desc["rotatable_bonds"])

    # Base fragment ease
    size_penalty = max(0.0, (heavy - 24) * 0.045)
    ring_penalty = max(0.0, (rings - 3) * 0.28)
    chiral_centers = smiles.count("@")
    stereo_penalty = chiral_centers * 0.42
    spiro_or_macro = (smiles.count("12") + smiles.count("23") + smiles.count("34")) * 0.18
    unusual_atoms = (smiles.count("B") + smiles.count("P") + smiles.count("I")) * 0.35
    rot_bonus_or_pen = max(0.0, (rot_bonds - 8) * 0.12)

    # Reward common medicinal-chemistry coupling handles (amides, sulfonamides, aryl ethers)
    coupling_bonus = 0.0
    if "C(=O)N" in smiles or "NC(=O)" in smiles:
        coupling_bonus += 0.25
    if "S(=O)(=O)N" in smiles:
        coupling_bonus += 0.15
    if "c1" in smiles and "c2" in smiles:
        coupling_bonus += 0.15

    raw_sa = 2.05 + size_penalty + ring_penalty + stereo_penalty + spiro_or_macro + unusual_atoms + rot_bonus_or_pen - coupling_bonus
    sa_score = round(max(1.2, min(9.5, raw_sa)), 2)

    # Normalized [0, 1] where SA=1.5 -> 0.94, SA=6.0 -> 0.38
    sa_normalized = round(max(0.05, min(0.99, 1.0 - (sa_score - 1.0) / 8.5)), 4)

    complexity_class = (
        "Facile (1-3 steps)" if sa_score <= 2.9 else
        "Moderate (3-5 steps)" if sa_score <= 4.3 else
        "Complex (>5 steps)"
    )

    return {
        "sa_score": sa_score,
        "sa_normalized": sa_normalized,
        "chiral_centers": chiral_centers,
        "complexity_class": complexity_class,
    }


def predict_admet(smiles: str, desc: Dict[str, object]) -> Dict[str, object]:
    """
    Evaluate ADMET profile: Lipinski Ro5, Veber oral bioavailability, QED,
    hERG cardiotoxicity risk, and Hepatotoxicity / PAINS structural alerts.
    """
    mw = float(desc["mw"])
    clogp = float(desc["clogp"])
    tpsa = float(desc["tpsa"])
    hbd = int(desc["hbd"])
    hba = int(desc["hba"])
    rot_bonds = int(desc["rotatable_bonds"])
    arom_rings = int(desc["aromatic_rings"])
    qed = float(desc["qed"])

    # Lipinski Rule of 5
    lipinski_violations = sum(
        [
            mw > 500.0,
            clogp > 5.0,
            hbd > 5,
            hba > 10,
        ]
    )

    # Veber Oral Bioavailability Rules
    veber_pass = (tpsa <= 140.0) and (rot_bonds <= 10)

    # hERG Cardiotoxicity heuristic risk: basic amine + lipophilicity + aromatic rings
    has_basic_amine = any(pat in smiles for pat in ("N(C)C", "N1CCN", "N1CCC", "NCC", "CN1CC"))
    herg_score = 0.15
    if has_basic_amine and clogp > 3.2:
        herg_score += 0.35
    if clogp > 4.2:
        herg_score += 0.22
    if arom_rings >= 4:
        herg_score += 0.18
    herg_risk = "High" if herg_score >= 0.65 else ("Moderate" if herg_score >= 0.42 else "Low")

    # Hepatotoxicity (DILI) & PAINS structural alerts
    alerts: List[str] = []
    if "[N+](=O)[O-]" in smiles:
        alerts.append("Nitroaromatic (Mutagenicity / DILI)")
    if "C=CC(=O)" in smiles:
        alerts.append("Acrylamide Michael Acceptor (Covalent Reactivity)")
    if "NN" in smiles and "c" not in smiles[:4]:
        alerts.append("Hydrazine / Hydrazide Alert")
    if "C(=O)Cl" in smiles or "C(=O)Br" in smiles:
        alerts.append("Acyl Halide Reactive Group")
    if "Oc1ccc(O)cc1" in smiles:
        alerts.append("Hydroquinone / PAINS Redox Motif")
    if clogp > 4.8 and mw > 475:
        alerts.append("High Lipophilicity DILI Burden")

    hepato_risk = "High" if len(alerts) >= 2 else ("Moderate" if len(alerts) == 1 else "Low")

    # Composite ADMET score [0, 1]
    ro5_term = max(0.0, 1.0 - 0.25 * lipinski_violations)
    veber_term = 1.0 if veber_pass else 0.55
    herg_term = 1.0 if herg_risk == "Low" else (0.72 if herg_risk == "Moderate" else 0.38)
    hepato_term = 1.0 if hepato_risk == "Low" else (0.75 if hepato_risk == "Moderate" else 0.42)

    admet_score = round(
        0.35 * qed + 0.25 * ro5_term + 0.15 * veber_term + 0.15 * herg_term + 0.10 * hepato_term,
        4,
    )

    return {
        "admet_score": admet_score,
        "lipinski_violations": lipinski_violations,
        "lipinski_pass": lipinski_violations <= 1,
        "veber_pass": veber_pass,
        "herg_risk": herg_risk,
        "herg_probability": round(min(0.95, herg_score), 2),
        "hepatotoxicity_risk": hepato_risk,
        "structural_alerts": alerts,
    }


def predict_patent_novelty(smiles: str) -> Dict[str, object]:
    """
    Search candidate against known patented reference compounds using Morgan Tanimoto similarity.
    Flags candidates with similarity >= 0.70 (High Overlap) or >= 0.50 (Moderate Proximity).
    """
    max_sim = 0.0
    nearest_ref = PATENT_REFERENCE_LIBRARY[0]

    for ref in PATENT_REFERENCE_LIBRARY:
        sim = tanimoto_similarity(smiles, ref.smiles)
        if sim > max_sim:
            max_sim = sim
            nearest_ref = ref

    if max_sim >= 0.70:
        patent_flag = "High Patent Overlap"
    elif max_sim >= 0.50:
        patent_flag = "Moderate Scaffold Proximity"
    else:
        patent_flag = "Novel Scaffold"

    # Smooth penalty curve: Tanimoto 0.20 -> novelty 0.94, 0.75 -> novelty 0.25
    novelty_score = round(max(0.05, min(0.99, 1.0 - max(0.0, max_sim - 0.12) ** 1.15 * 1.15)), 4)

    return {
        "patent_novelty": novelty_score,
        "max_patent_similarity": round(max_sim, 3),
        "nearest_patent_compound": nearest_ref.compound_name,
        "nearest_patent_number": nearest_ref.patent_number,
        "nearest_patent_assignee": nearest_ref.assignee,
        "nearest_patent_status": nearest_ref.status,
        "patent_flag": patent_flag,
    }


def evaluate_all_properties(
    smiles: str,
    target: TargetProfile,
    weights: Dict[str, float] | None = None,
) -> Dict[str, object]:
    """Compute descriptors and all four objective scores plus weighted composite score."""
    desc = compute_descriptors(smiles)
    if not desc.get("valid"):
        return {"valid": False, "smiles": smiles}

    raw_w = weights if isinstance(weights, dict) else {}
    def _w(key: str, default: float) -> float:
        try:
            v = float(raw_w.get(key, default))
            return v if math.isfinite(v) and v > 0 else default
        except (TypeError, ValueError):
            return default

    w = {
        "binding": _w("binding", 0.35),
        "sa": _w("sa", 0.20),
        "admet": _w("admet", 0.25),
        "patent": _w("patent", 0.20),
    }
    w_sum = max(1e-6, sum(w.values()))
    wb = w["binding"] / w_sum
    ws = w["sa"] / w_sum
    wa = w["admet"] / w_sum
    wp = w["patent"] / w_sum

    binding = predict_binding_affinity(smiles, desc, target)
    sa = predict_synthetic_accessibility(smiles, desc)
    admet = predict_admet(smiles, desc)
    patent = predict_patent_novelty(smiles)

    composite = (
        wb * float(binding["binding_score"])
        + ws * float(sa["sa_normalized"])
        + wa * float(admet["admet_score"])
        + wp * float(patent["patent_novelty"])
    )

    # Extra penalty if high patent overlap
    if float(patent["max_patent_similarity"]) >= 0.70:
        composite *= 0.78

    return {
        "valid": True,
        "smiles": smiles,
        "descriptors": desc,
        "binding": binding,
        "sa": sa,
        "admet": admet,
        "patent": patent,
        "composite_score": round(composite, 4),
    }
