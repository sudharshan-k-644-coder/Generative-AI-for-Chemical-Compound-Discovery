"""
Export utilities for ranked molecular candidates in CSV and V2000 SDF formats.
"""

from __future__ import annotations

import csv
import io
from typing import Dict, List

from .chem_utils import generate_molblock_v2000


def _safe_csv_text(val: object) -> str:
    s = str(val if val is not None else "")
    if s.startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + s
    return s


def export_candidates_csv(
    candidates: List[Dict[str, object]],
    docking_map: Dict[str, Dict[str, object]] | None = None,
    retro_map: Dict[str, Dict[str, object]] | None = None,
) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Rank",
            "Compound_ID",
            "SMILES",
            "Formula",
            "Composite_Score",
            "Pareto_Optimal",
            "Binding_Score",
            "Predicted_pIC50",
            "Predicted_Kd_nM",
            "SA_Score_1_to_10",
            "SA_Normalized",
            "ADMET_Score",
            "QED",
            "MW",
            "cLogP",
            "TPSA",
            "HBD",
            "HBA",
            "Lipinski_Violations",
            "Veber_Pass",
            "hERG_Risk",
            "Hepatotoxicity_Risk",
            "Patent_Novelty_Score",
            "Max_Patent_Tanimoto",
            "Nearest_Patent_Compound",
            "Patent_Flag",
            "Docking_dG_kcal_mol",
            "Retro_Steps",
        ]
    )

    dock_lookup = docking_map or {}
    retro_lookup = retro_map or {}

    for c in candidates:
        cid = str(c["compound_id"])
        desc = c["descriptors"]
        bind = c["binding"]
        sa = c["sa"]
        admet = c["admet"]
        pat = c["patent"]
        dock = dock_lookup.get(cid, {})
        retro = retro_lookup.get(cid, {})

        writer.writerow(
            [
                c["rank"],
                _safe_csv_text(cid),
                c["smiles"],
                _safe_csv_text(desc["formula"]),  # type: ignore[index]
                c["composite_score"],
                c.get("pareto_optimal", False),
                bind["binding_score"],  # type: ignore[index]
                bind["predicted_pic50"],  # type: ignore[index]
                bind["predicted_kd_nm"],  # type: ignore[index]
                sa["sa_score"],  # type: ignore[index]
                sa["sa_normalized"],  # type: ignore[index]
                admet["admet_score"],  # type: ignore[index]
                desc["qed"],  # type: ignore[index]
                desc["mw"],  # type: ignore[index]
                desc["clogp"],  # type: ignore[index]
                desc["tpsa"],  # type: ignore[index]
                desc["hbd"],  # type: ignore[index]
                desc["hba"],  # type: ignore[index]
                admet["lipinski_violations"],  # type: ignore[index]
                admet["veber_pass"],  # type: ignore[index]
                _safe_csv_text(admet["herg_risk"]),  # type: ignore[index]
                _safe_csv_text(admet["hepatotoxicity_risk"]),  # type: ignore[index]
                pat["patent_novelty"],  # type: ignore[index]
                pat["max_patent_similarity"],  # type: ignore[index]
                _safe_csv_text(pat["nearest_patent_compound"]),  # type: ignore[index]
                _safe_csv_text(pat["patent_flag"]),  # type: ignore[index]
                dock.get("docking_affinity_kcal_mol", ""),
                retro.get("step_count", ""),
            ]
        )

    return buf.getvalue()


def export_candidates_sdf(
    candidates: List[Dict[str, object]],
    docking_map: Dict[str, Dict[str, object]] | None = None,
) -> str:
    """Generate a valid multi-molecule V2000 SDF file with property data blocks."""
    dock_lookup = docking_map or {}
    blocks: List[str] = []

    for c in candidates:
        cid = str(c["compound_id"])
        smi = str(c["smiles"])
        desc = c["descriptors"]
        bind = c["binding"]
        sa = c["sa"]
        admet = c["admet"]
        pat = c["patent"]
        dock = dock_lookup.get(cid, {})

        molblock = generate_molblock_v2000(smi, title=cid)
        props = [
            f">  <COMPOUND_ID>\n{cid}\n",
            f">  <SMILES>\n{smi}\n",
            f">  <RANK>\n{c['rank']}\n",
            f">  <COMPOSITE_SCORE>\n{c['composite_score']}\n",
            f">  <PREDICTED_PIC50>\n{bind['predicted_pic50']}\n",  # type: ignore[index]
            f">  <SA_SCORE>\n{sa['sa_score']}\n",  # type: ignore[index]
            f">  <ADMET_SCORE>\n{admet['admet_score']}\n",  # type: ignore[index]
            f">  <QED>\n{desc['qed']}\n",  # type: ignore[index]
            f">  <PATENT_NOVELTY>\n{pat['patent_novelty']}\n",  # type: ignore[index]
            f">  <PATENT_FLAG>\n{pat['patent_flag']}\n",  # type: ignore[index]
            f">  <HERG_RISK>\n{admet['herg_risk']}\n",  # type: ignore[index]
            f">  <DOCKING_DG_KCAL_MOL>\n{dock.get('docking_affinity_kcal_mol', 'N/A')}\n",
            "$$$$",
        ]
        blocks.append(molblock + "\n".join(props))

    return "\n".join(blocks) + "\n"
