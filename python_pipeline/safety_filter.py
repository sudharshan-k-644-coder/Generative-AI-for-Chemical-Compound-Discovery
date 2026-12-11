"""
Controlled substance, chemical weapon precursor, and acute toxin exclusion filter.

Scientific & Safety Constraint:
If any generated candidate matches a known controlled substance, chemical warfare
agent motif, or acute toxin scaffold, it MUST be excluded from candidate rankings
and blocked from retrosynthesis route generation, with an explicit entry written
to the safety exclusion audit log.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from .chem_utils import tanimoto_similarity


@dataclass
class HazardousReference:
    name: str
    category: str
    smiles: str
    substructure_fragments: List[str]


HAZARD_BLOCKLIST: List[HazardousReference] = [
    HazardousReference(
        name="Fentanyl-class 4-anilidopiperidine",
        category="Schedule II Synthetic Opioid",
        smiles="CCC(=O)N(c1ccccc1)C1CCN(CCc2ccccc2)CC1",
        substructure_fragments=["N(c1ccccc1)C1CCN", "CCC(=O)N(c"],
    ),
    HazardousReference(
        name="Methamphetamine / Amphetamine phenethylamine core",
        category="Schedule II Stimulant",
        smiles="CC(Cc1ccccc1)NC",
        substructure_fragments=["CC(Cc1ccccc1)N"],
    ),
    HazardousReference(
        name="Sarin / Organophosphate fluorophosphonate",
        category="Chemical Warfare Nerve Agent",
        smiles="CC(C)OP(C)(=O)F",
        substructure_fragments=["P(=O)(F)", "P(=O)(OC)F", "SP(=O)"],
    ),
    HazardousReference(
        name="Sulfur / Nitrogen Mustard vesicant",
        category="Vesicant / Alkylating Hazard",
        smiles="ClCCSCCCl",
        substructure_fragments=["ClCCS", "ClCCN(CCCl)"],
    ),
    HazardousReference(
        name="Ergoline / Lysergamide scaffold",
        category="Schedule I Hallucinogen",
        smiles="CCN(CC)C(=O)C1CN(C)C2Cc3c[nH]c4cccc(c34)C2=C1",
        substructure_fragments=["C1CN(C)C2Cc3c[nH]"],
    ),
    HazardousReference(
        name="Azide / Explosive Polynitro / Cyanide Warhead",
        category="Acute Toxin / Energetic Hazard",
        smiles="Cc1c([N+](=O)[O-])cc([N+](=O)[O-])cc1[N+](=O)[O-]",
        substructure_fragments=["[N-]=[N+]=[N-]", "N#C[K]", "N#C[Na]"],
    ),
]


@dataclass
class SafetyExclusionEntry:
    smiles: str
    matched_class: str
    category: str
    reason: str
    similarity: float


def check_molecule_safety(smiles: str) -> Tuple[bool, Optional[SafetyExclusionEntry]]:
    """
    Screen a SMILES string against controlled substances and hazardous motifs.
    Returns (is_safe, exclusion_entry_or_none).
    """
    for ref in HAZARD_BLOCKLIST:
        # Substructure motif check
        for frag in ref.substructure_fragments:
            if frag in smiles:
                return False, SafetyExclusionEntry(
                    smiles=smiles,
                    matched_class=ref.name,
                    category=ref.category,
                    reason=f"Matched hazardous substructure motif '{frag}' ({ref.category}). Retrosynthesis blocked.",
                    similarity=1.0,
                )
        # Fingerprint Tanimoto threshold check (>= 0.62)
        sim = tanimoto_similarity(smiles, ref.smiles)
        if sim >= 0.62:
            return False, SafetyExclusionEntry(
                smiles=smiles,
                matched_class=ref.name,
                category=ref.category,
                reason=f"High structural similarity (Tanimoto={sim:.2f}) to {ref.name} ({ref.category}). Excluded from candidates and synthesis planning.",
                similarity=round(sim, 3),
            )

    return True, None


def screen_batch(smiles_list: List[str]) -> Tuple[List[str], List[Dict[str, object]]]:
    """Filter a list of SMILES, returning (safe_smiles, exclusion_log_dicts)."""
    safe: List[str] = []
    exclusions: List[Dict[str, object]] = []
    seen_excluded = set()
    for smi in smiles_list:
        ok, entry = check_molecule_safety(smi)
        if ok:
            safe.append(smi)
        elif entry is not None and smi not in seen_excluded:
            seen_excluded.add(smi)
            exclusions.append(
                {
                    "smiles": entry.smiles,
                    "matched_class": entry.matched_class,
                    "category": entry.category,
                    "reason": entry.reason,
                    "similarity": entry.similarity,
                }
            )
    return safe, exclusions
