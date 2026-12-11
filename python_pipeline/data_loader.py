"""
Target-specific ChEMBL-format bioactivity data loader and patent reference dataset.

Expected Input Format (ChEMBL Bioactivity CSV / JSON):
Required columns:
  - molecule_chembl_id (str): Compound identifier (e.g., 'CHEMBL553')
  - canonical_smiles (str): Valid SMILES string
  - pchembl_value (float): Standardized -log10(IC50/Kd/Ki in M), typically 4.0-10.5
Optional columns:
  - standard_type (str): 'IC50', 'Ki', 'Kd', 'EC50'
  - standard_value (float): Activity in nM
  - target_chembl_id (str): ChEMBL target ID
"""

from __future__ import annotations

import csv
import io
import json
import math
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from .chem_utils import is_valid_smiles


@dataclass
class BioactivityRecord:
    molecule_chembl_id: str
    canonical_smiles: str
    pchembl_value: float
    standard_type: str = "IC50"
    standard_value_nm: float = 10.0


@dataclass
class TargetProfile:
    target_id: str
    name: str
    chembl_id: str
    pdb_id: str
    uniprot_id: str
    protein_family: str
    pocket_residues: List[str]
    ideal_mw: float
    ideal_clogp: float
    ideal_tpsa: float
    min_hbd: int
    min_hba: int
    key_scaffolds: List[str]
    bioactivity_records: List[BioactivityRecord] = field(default_factory=list)


@dataclass
class PatentReference:
    compound_name: str
    patent_number: str
    assignee: str
    status: str
    smiles: str


PATENT_REFERENCE_LIBRARY: List[PatentReference] = [
    PatentReference(
        compound_name="Erlotinib",
        patent_number="US5747498A",
        assignee="OSI Pharmaceuticals / Pfizer",
        status="Expired / Generic",
        smiles="COCCOc1cc2ncnc(Nc3cccc(C#C)c3)c2cc1OCCOC",
    ),
    PatentReference(
        compound_name="Gefitinib",
        patent_number="US5770599A",
        assignee="AstraZeneca",
        status="Expired / Generic",
        smiles="COc1cc2ncnc(Nc3ccc(F)c(Cl)c3)c2cc1OCCCN1CCOCC1",
    ),
    PatentReference(
        compound_name="Osimertinib",
        patent_number="WO2013014448A1",
        assignee="AstraZeneca",
        status="Active Orange Book",
        smiles="C=CC(=O)Nc1cc(Nc2nccc(-c3cn(C)c4ccccc34)n2)c(OC)cc1N(C)CCN(C)C",
    ),
    PatentReference(
        compound_name="Vemurafenib",
        patent_number="US7863288B2",
        assignee="Plexxikon / Roche",
        status="Active Patent Estate",
        smiles="CCCS(=O)(=O)Nc1ccc(F)c(C(=O)c2c[nH]c3ncc(-c4ccc(Cl)cc4)cc23)c1F",
    ),
    PatentReference(
        compound_name="Dabrafenib",
        patent_number="US7994185B2",
        assignee="GlaxoSmithKline / Novartis",
        status="Active Patent Estate",
        smiles="CC(C)(C)c1nc(-c2cccc(NS(=O)(=O)c3c(F)cccc3F)c2F)c(-c2ccnc(N)n2)s1",
    ),
    PatentReference(
        compound_name="Ruxolitinib",
        patent_number="US7598257B2",
        assignee="Incyte / Novartis",
        status="Active Patent Estate",
        smiles="N#CC[C@H](C1CCCC1)n1cc(-c2ncnc3[nH]ccc23)cn1",
    ),
    PatentReference(
        compound_name="Fedratinib",
        patent_number="US7528143B2",
        assignee="TargeGen / BMS",
        status="Active Patent Estate",
        smiles="Cc1cnc(Nc2ccc(OCCN3CCCC3)cc2)nc1Nc1cccc(S(=O)(=O)NC(C)(C)C)c1",
    ),
    PatentReference(
        compound_name="Nirmatrelvir",
        patent_number="WO2021250648A1",
        assignee="Pfizer",
        status="Active Patent Estate",
        smiles="CC1(C)C2C1C(N(C2)C(=O)C(NC(=O)C(F)(F)F)C(C)(C)C)C(=O)NC(CC1CCNC1=O)C#N",
    ),
    PatentReference(
        compound_name="Ensitrelvir",
        patent_number="WO2022138782A1",
        assignee="Shionogi",
        status="Active Patent Estate",
        smiles="Cn1nc(C)nc1Cn1c(=O)n(Cc2cc(F)c(F)c(F)c2)c(=O)n(-c2ccc3ncc(Cl)cc3c2)c1=O",
    ),
    PatentReference(
        compound_name="Dinaciclib",
        patent_number="US7119200B2",
        assignee="Schering / Merck",
        status="Expired / Clinical",
        smiles="CCc1nn2c(NCc3ccc[n+]([O-])c3)cc(N3CCCCC3CCO)nc2c1C",
    ),
    PatentReference(
        compound_name="Imatinib",
        patent_number="US5521184A",
        assignee="Novartis",
        status="Expired / Generic",
        smiles="Cc1ccc(NC(=O)c2ccc(CN3CCN(C)CC3)cc2)cc1Nc1nccc(-c2cccnc2)n1",
    ),
    PatentReference(
        compound_name="Lapatinib",
        patent_number="US6727256B1",
        assignee="GlaxoSmithKline",
        status="Expired / Generic",
        smiles="CS(=O)(=O)CCNCc1ccc(-c2ccc3ncnc(Nc4ccc(OCc5cccc(F)c5)c(Cl)c4)c3c2)o1",
    ),
]


TARGETS: Dict[str, TargetProfile] = {
    "EGFR": TargetProfile(
        target_id="EGFR",
        name="Epidermal Growth Factor Receptor (EGFR L858R/T790M)",
        chembl_id="CHEMBL203",
        pdb_id="1M17",
        uniprot_id="P00533",
        protein_family="Receptor Tyrosine Kinase",
        pocket_residues=["Met793 (Hinge NH/O)", "Thr790 (Gatekeeper)", "Lys745 (Catalytic)", "Leu718 (P-loop)", "Cys797"],
        ideal_mw=415.0,
        ideal_clogp=3.2,
        ideal_tpsa=78.0,
        min_hbd=1,
        min_hba=5,
        key_scaffolds=[
            "c1ncc2ncnc(N)c2c1",  # 4-aminoquinazoline
            "c1nc(N)ncc1",  # 2-aminopyrimidine
            "c1ccc2[nH]ccc2c1",  # indole
        ],
        bioactivity_records=[
            BioactivityRecord("CHEMBL553", "COCCOc1cc2ncnc(Nc3cccc(C#C)c3)c2cc1OCCOC", 8.70, "IC50", 2.0),
            BioactivityRecord("CHEMBL939", "COc1cc2ncnc(Nc3ccc(F)c(Cl)c3)c2cc1OCCCN1CCOCC1", 7.48, "IC50", 33.0),
            BioactivityRecord("CHEMBL3353410", "Cn1cc(-c2nc(Nc3ccc(N4CCN(C)CC4)cc3OC)ncc2)c2ccccc21", 8.40, "IC50", 4.0),
            BioactivityRecord("CHEMBL1789941", "COc1cc(N2CCC(N3CCN(C)CC3)CC2)ccc1Nc1ncc(Cl)c(Nc2ccccc2P(C)(C)=O)n1", 8.92, "IC50", 1.2),
            BioactivityRecord("CHEMBL2103830", "COc1cc2ncnc(Nc3ccc(F)c(Cl)c3)c2cc1OC1CCOC1", 8.15, "IC50", 7.1),
            BioactivityRecord("CHEMBL1173655", "Cc1cc(Nc2ncnc3ccc(OCCN4CCOCC4)cc23)ccc1F", 7.85, "IC50", 14.1),
        ],
    ),
    "BRAF_V600E": TargetProfile(
        target_id="BRAF_V600E",
        name="Serine/Threonine-Protein Kinase B-raf (BRAF V600E)",
        chembl_id="CHEMBL5145",
        pdb_id="3OG7",
        uniprot_id="P15056",
        protein_family="RAF Ser/Thr Kinase",
        pocket_residues=["Cys532 (Hinge)", "Asp594 (DFG)", "Glu501 (alphaC)", "Lys483 (Catalytic)", "Trp531"],
        ideal_mw=445.0,
        ideal_clogp=3.6,
        ideal_tpsa=86.0,
        min_hbd=2,
        min_hba=5,
        key_scaffolds=[
            "c1cnc2[nH]ccc2c1",  # 7-azaindole
            "c1nc(N)ncc1",  # aminopyrimidine
            "S(=O)(=O)N",  # sulfonamide DFG-in anchor
        ],
        bioactivity_records=[
            BioactivityRecord("CHEMBL1229517", "CCCS(=O)(=O)Nc1ccc(F)c(C(=O)c2c[nH]c3ncc(-c4ccc(Cl)cc4)cc23)c1F", 7.51, "IC50", 31.0),
            BioactivityRecord("CHEMBL2028663", "CC(C)(C)c1nc(-c2cccc(NS(=O)(=O)c3c(F)cccc3F)c2F)c(-c2ccnc(N)n2)s1", 9.15, "IC50", 0.7),
            BioactivityRecord("CHEMBL2179012", "COc1cc(-c2c[nH]c3ncc(Cl)cc23)ccc1NS(=O)(=O)CC(F)F", 8.20, "IC50", 6.3),
            BioactivityRecord("CHEMBL3126501", "Cc1ccc(C(=O)Nc2cccc(C(F)(F)F)c2)cc1Nc1nccc(-c2cccnc2)n1", 7.90, "IC50", 12.6),
            BioactivityRecord("CHEMBL2418910", "Fc1ccc(NS(=O)(=O)c2cc(F)ccc2-c2nc(C3CC3)nc3[nH]ccc23)cc1", 8.45, "IC50", 3.5),
        ],
    ),
    "SARS_COV2_MPRO": TargetProfile(
        target_id="SARS_COV2_MPRO",
        name="SARS-CoV-2 Main Protease (3CLpro / Mpro)",
        chembl_id="CHEMBL4523582",
        pdb_id="6LU7",
        uniprot_id="P0DTD1",
        protein_family="Cysteine Protease",
        pocket_residues=["Cys145 (Catalytic)", "His41 (Catalytic Dyad)", "Glu166 (S1 Pocket)", "His163 (S1)", "Gln189 (S4)"],
        ideal_mw=430.0,
        ideal_clogp=2.3,
        ideal_tpsa=98.0,
        min_hbd=2,
        min_hba=6,
        key_scaffolds=[
            "C(=O)NC",  # peptidomimetic amide
            "c1nnc2ccccc12",  # triazole/triazine core
            "O=C1NCCc2ccccc21",  # lactam S1 mimetic
        ],
        bioactivity_records=[
            BioactivityRecord("CHEMBL4802135", "CC(C)CC(NC(=O)c1cc2ccccc2[nH]1)C(=O)NCc1ccc(F)cc1C#N", 7.80, "IC50", 15.8),
            BioactivityRecord("CHEMBL4781220", "Cn1nc(C)nc1Cn1c(=O)n(Cc2cc(F)c(F)c(F)c2)c(=O)n(-c2ccc3ncc(Cl)cc3c2)c1=O", 7.89, "IC50", 13.0),
            BioactivityRecord("CHEMBL4750211", "O=C(Nc1ccc2ncccc2c1)c1cc(C(F)(F)F)ccc1NC(=O)C1CC1", 7.45, "IC50", 35.5),
            BioactivityRecord("CHEMBL4799104", "Cc1cncc(-c2cc(C(=O)Nc3cccc(Cl)c3)n(C)n2)c1", 7.12, "IC50", 75.8),
            BioactivityRecord("CHEMBL4801122", "N#Cc1ccc(NC(=O)c2cc3ccc(F)cc3[nH]2)cc1N1CCOCC1", 7.62, "IC50", 24.0),
        ],
    ),
    "JAK2": TargetProfile(
        target_id="JAK2",
        name="Tyrosine-Protein Kinase JAK2",
        chembl_id="CHEMBL2971",
        pdb_id="3KRR",
        uniprot_id="O60674",
        protein_family="Janus Kinase (Non-Receptor TK)",
        pocket_residues=["Leu932 (Hinge)", "Glu930 (Hinge)", "Val863 (G-loop)", "Asp994 (DFG)", "Met929"],
        ideal_mw=385.0,
        ideal_clogp=2.7,
        ideal_tpsa=82.0,
        min_hbd=1,
        min_hba=5,
        key_scaffolds=[
            "c1ncnc2[nH]ccc12",  # pyrrolopyrimidine
            "c1ncc(N)nc1",  # 2-aminopyrimidine
        ],
        bioactivity_records=[
            BioactivityRecord("CHEMBL1789940", "N#CCC(C1CCCC1)n1cc(-c2ncnc3[nH]ccc23)cn1", 8.55, "IC50", 2.8),
            BioactivityRecord("CHEMBL1287853", "Cc1cnc(Nc2ccc(OCCN3CCCC3)cc2)nc1Nc1cccc(S(=O)(=O)NC(C)(C)C)c1", 8.52, "IC50", 3.0),
            BioactivityRecord("CHEMBL221959", "Cc1cc(Nc2nccc(-c3ccnc4[nH]ccc34)n2)ccc1N1CCN(C)CC1", 8.10, "IC50", 7.9),
            BioactivityRecord("CHEMBL2105717", "O=C(NCC#N)c1ccc(-c2ccnc3[nH]ccc23)cc1", 8.22, "IC50", 6.0),
            BioactivityRecord("CHEMBL3301610", "Cc1nc(Nc2ccc(S(=O)(=O)N3CCCC3)cc2)ncc1-c1ccc(F)cc1", 7.75, "IC50", 17.8),
        ],
    ),
    "CDK2": TargetProfile(
        target_id="CDK2",
        name="Cyclin-Dependent Kinase 2 (CDK2 / Cyclin A)",
        chembl_id="CHEMBL301",
        pdb_id="1H1P",
        uniprot_id="P24941",
        protein_family="CMGC Ser/Thr Kinase",
        pocket_residues=["Leu83 (Hinge)", "Glu81 (Hinge)", "Lys33 (Catalytic)", "Phe80 (Gatekeeper)", "Asp145 (DFG)"],
        ideal_mw=375.0,
        ideal_clogp=2.5,
        ideal_tpsa=84.0,
        min_hbd=2,
        min_hba=5,
        key_scaffolds=[
            "c1nc2c(N)ncnc2[nH]1",  # purine
            "c1nc2[nH]ncc2nc1",  # pyrazolopyrimidine
        ],
        bioactivity_records=[
            BioactivityRecord("CHEMBL14762", "CCc1nc(NCc2ccccc2)c2ncn(C(C)C)c2n1", 7.25, "IC50", 56.2),
            BioactivityRecord("CHEMBL522892", "CCc1nn2c(NCc3ccccc3)cc(N3CCCCC3CCO)nc2c1C", 8.40, "IC50", 4.0),
            BioactivityRecord("CHEMBL189963", "Nc1nc(Nc2ccc(S(N)(=O)=O)cc2)nn2ccnc12", 8.05, "IC50", 8.9),
            BioactivityRecord("CHEMBL408513", "Oc1ccc(Nc2nccc(-c3c(C4CC4)nc4ccccn34)n2)cc1", 7.90, "IC50", 12.6),
            BioactivityRecord("CHEMBL199911", "COc1cc(Nc2nc(N3CCOCC3)nc3[nH]ncc23)ccc1F", 7.70, "IC50", 20.0),
        ],
    ),
}


def get_target_profile(target_id: str) -> TargetProfile:
    return TARGETS.get(target_id, TARGETS["EGFR"])


def list_targets_summary() -> List[Dict[str, object]]:
    out = []
    for tid, t in TARGETS.items():
        out.append(
            {
                "target_id": tid,
                "name": t.name,
                "chembl_id": t.chembl_id,
                "pdb_id": t.pdb_id,
                "uniprot_id": t.uniprot_id,
                "protein_family": t.protein_family,
                "pocket_residues": t.pocket_residues,
                "record_count": len(t.bioactivity_records),
                "mean_pchembl": round(
                    sum(r.pchembl_value for r in t.bioactivity_records)
                    / max(1, len(t.bioactivity_records)),
                    2,
                ),
            }
        )
    return out


def parse_custom_chembl_csv(csv_text: str, target_name: str = "Custom Target") -> Tuple[Optional[TargetProfile], List[str]]:
    """
    Parse user-supplied ChEMBL-formatted CSV data.
    Expected headers: molecule_chembl_id, canonical_smiles, pchembl_value
    """
    MAX_RECORDS = 250
    MAX_WARNINGS = 25
    warnings: List[str] = []
    truncated_warnings = 0

    def add_warning(msg: str) -> None:
        nonlocal truncated_warnings
        if len(warnings) < MAX_WARNINGS:
            warnings.append(msg)
        else:
            truncated_warnings += 1

    clean_target_name = (
        target_name.replace("\r", " ").replace("\n", " ").strip()[:120]
        or "Custom Target"
    )

    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    if not reader.fieldnames:
        return None, ["CSV has no header row."]

    headers = {h.strip().lower(): h for h in reader.fieldnames if h}
    smiles_col = headers.get("canonical_smiles") or headers.get("smiles")
    id_col = headers.get("molecule_chembl_id") or headers.get("id")
    pchembl_col = headers.get("pchembl_value") or headers.get("pic50")

    if not smiles_col:
        return None, ["Missing required column: 'canonical_smiles' (or 'smiles')."]

    records: List[BioactivityRecord] = []
    for idx, row in enumerate(reader):
        if len(records) >= MAX_RECORDS:
            add_warning(f"Dataset capped at {MAX_RECORDS} valid records for interactive optimization.")
            break
        smi = (row.get(smiles_col) or "").strip()
        if not smi or len(smi) > 500 or not is_valid_smiles(smi):
            add_warning(f"Row {idx + 2}: invalid or unsupported SMILES skipped.")
            continue
        raw_cid = (row.get(id_col) or f"CUSTOM_{idx + 1}").strip() if id_col else f"CUSTOM_{idx + 1}"
        cid = raw_cid.replace("\r", "").replace("\n", "")[:64] or f"CUSTOM_{idx + 1}"
        try:
            pval = float(row.get(pchembl_col) or 7.0) if pchembl_col else 7.0
            if not math.isfinite(pval):
                raise ValueError("Non-finite pChEMBL")
            if pval < 0.0 or pval > 15.0:
                pval = max(0.0, min(15.0, pval))
                add_warning(f"Row {idx + 2}: pChEMBL clamped to [0.0, 15.0].")
        except (ValueError, TypeError):
            pval = 7.0
            add_warning(f"Row {idx + 2}: non-numeric pChEMBL defaulted to 7.0.")
        nm = round(10 ** (9.0 - pval), 2)
        records.append(
            BioactivityRecord(
                molecule_chembl_id=cid,
                canonical_smiles=smi,
                pchembl_value=round(pval, 3),
                standard_type="IC50",
                standard_value_nm=nm,
            )
        )

    if truncated_warnings > 0:
        warnings.append(f"...and {truncated_warnings} additional CSV parsing warnings.")

    if not records:
        return None, warnings + ["No valid SMILES records found in uploaded CSV."]

    profile = TargetProfile(
        target_id="CUSTOM",
        name=clean_target_name,
        chembl_id="USER_UPLOAD",
        pdb_id="CUSTOM",
        uniprot_id="USER",
        protein_family="User-Defined Target",
        pocket_residues=["Active Site Pocket A", "Hinge / H-Bond Anchor", "Hydrophobic Subpocket"],
        ideal_mw=400.0,
        ideal_clogp=2.8,
        ideal_tpsa=82.0,
        min_hbd=1,
        min_hba=4,
        key_scaffolds=[],
        bioactivity_records=records,
    )
    return profile, warnings
