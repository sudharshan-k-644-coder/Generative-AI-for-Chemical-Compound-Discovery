"""
Unified Pipeline Entrypoint (`python3 -m python_pipeline.app`).

Supports:
  1. JSON stdin/stdout RPC mode (`--action targets|run|export`) invoked by the Node/Express server
  2. Standalone CLI demonstration mode (`--cli --target EGFR --epochs 6`)
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import Dict

from .chem_utils import HAS_RDKIT
from .data_loader import (
    PATENT_REFERENCE_LIBRARY,
    get_target_profile,
    list_targets_summary,
    parse_custom_chembl_csv,
)
from .docking import HAS_VINA, run_docking_validation
from .evaluation import evaluate_generation_run
from .exporter import export_candidates_csv, export_candidates_sdf
from .optimizer import MultiObjectiveRLOptimizer
from .retrosynthesis import analyze_retrosynthesis


def _safe_int(value: object, default: int, lo: int, hi: int) -> int:
    try:
        if isinstance(value, bool):
            return default
        parsed = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, parsed))


def _safe_float(value: object, default: float, lo: float, hi: float) -> float:
    import math

    try:
        if isinstance(value, bool):
            return default
        parsed = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    if not math.isfinite(parsed):
        return default
    return max(lo, min(hi, parsed))


def run_full_pipeline(payload: Dict[str, object]) -> Dict[str, object]:
    if not isinstance(payload, dict):
        return {"error": "Payload must be a JSON object."}

    target_id = str(payload.get("target_id", "EGFR"))
    custom_csv = payload.get("custom_csv")
    custom_target_name = str(payload.get("custom_target_name", "Custom ChEMBL Target"))
    csv_warnings: list[str] = []

    if custom_csv and isinstance(custom_csv, str) and custom_csv.strip():
        custom_profile, warnings = parse_custom_chembl_csv(custom_csv, custom_target_name)
        csv_warnings = warnings
        if custom_profile is None:
            return {"error": "; ".join(warnings), "warnings": warnings}
        target = custom_profile
    else:
        target = get_target_profile(target_id)

    raw_weights = payload.get("weights")
    w_dict = raw_weights if isinstance(raw_weights, dict) else {}
    weights = {
        "binding": _safe_float(w_dict.get("binding"), 0.35, 0.01, 1.0),
        "sa": _safe_float(w_dict.get("sa"), 0.20, 0.01, 1.0),
        "admet": _safe_float(w_dict.get("admet"), 0.25, 0.01, 1.0),
        "patent": _safe_float(w_dict.get("patent"), 0.20, 0.01, 1.0),
    }
    n_epochs = _safe_int(payload.get("n_epochs"), 6, 2, 20)
    batch_size = _safe_int(payload.get("batch_size"), 18, 8, 64)
    temperature = _safe_float(payload.get("temperature"), 1.0, 0.3, 2.0)
    seed = _safe_int(payload.get("seed"), 42, 0, 2_000_000_000)
    top_k_validate = _safe_int(payload.get("top_k_validate"), 8, 1, 20)

    optimizer = MultiObjectiveRLOptimizer(
        target=target,
        weights=weights,
        n_epochs=n_epochs,
        batch_size=batch_size,
        temperature=temperature,
        seed=seed,
    )
    opt_out = optimizer.run()

    ranked = opt_out["ranked_candidates"]
    docking = run_docking_validation(ranked, target, top_k=top_k_validate)  # type: ignore[arg-type]
    retrosynthesis = analyze_retrosynthesis(ranked, top_k=top_k_validate)  # type: ignore[arg-type]
    evaluation = evaluate_generation_run(
        all_raw_generated=opt_out["all_raw_generated"],  # type: ignore[arg-type]
        all_valid_smiles=opt_out["all_valid_smiles"],  # type: ignore[arg-type]
        ranked_candidates=ranked,  # type: ignore[arg-type]
        safety_exclusions=opt_out["safety_exclusions"],  # type: ignore[arg-type]
        target=target,
    )

    dock_map = {str(p["compound_id"]): p for p in docking["docked_poses"]}  # type: ignore[index]
    retro_map = {str(r["compound_id"]): r for r in retrosynthesis["routes"]}  # type: ignore[index]

    return {
        "runtime": {
            "python_rdkit": HAS_RDKIT,
            "autodock_vina": HAS_VINA,
            "cheminformatics_backend": "RDKit C++" if HAS_RDKIT else "Pure-Python SMILES Graph & Morgan-Hash Engine (RDKit Fallback)",
        },
        "target": {
            "target_id": target.target_id,
            "name": target.name,
            "chembl_id": target.chembl_id,
            "pdb_id": target.pdb_id,
            "uniprot_id": target.uniprot_id,
            "protein_family": target.protein_family,
            "pocket_residues": target.pocket_residues,
            "training_records_count": len(target.bioactivity_records),
            "training_samples": [
                {
                    "molecule_chembl_id": r.molecule_chembl_id,
                    "canonical_smiles": r.canonical_smiles,
                    "pchembl_value": r.pchembl_value,
                    "standard_type": r.standard_type,
                    "standard_value_nm": r.standard_value_nm,
                }
                for r in target.bioactivity_records
            ],
        },
        "csv_warnings": csv_warnings,
        "candidates": ranked[:30],
        "epoch_history": opt_out["epoch_history"],
        "safety_exclusions": opt_out["safety_exclusions"],
        "docking": docking,
        "retrosynthesis": retrosynthesis,
        "evaluation": evaluation,
        "patent_library_size": len(PATENT_REFERENCE_LIBRARY),
        "exports": {
            "csv": export_candidates_csv(ranked[:30], dock_map, retro_map),  # type: ignore[arg-type]
            "sdf": export_candidates_sdf(ranked[:30], dock_map),  # type: ignore[arg-type]
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Generative AI for Chemical Compound Discovery Pipeline")
    parser.add_argument("--action", choices=["targets", "run", "cli"], default="cli")
    parser.add_argument("--target", default="EGFR")
    parser.add_argument("--epochs", type=int, default=6)
    parser.add_argument("--batch-size", type=int, default=18)
    args = parser.parse_args()

    if args.action == "targets":
        print(json.dumps({"targets": list_targets_summary(), "has_rdkit": HAS_RDKIT, "has_vina": HAS_VINA}, allow_nan=False))
        return

    if args.action == "run":
        raw = sys.stdin.read()
        try:
            payload = json.loads(raw) if raw.strip() else {}
        except json.JSONDecodeError:
            print(json.dumps({"error": "Invalid JSON payload supplied to Python pipeline."}, allow_nan=False))
            return
        result = run_full_pipeline(payload)
        print(json.dumps(result, allow_nan=False))
        return

    # Standalone CLI mode
    res = run_full_pipeline({"target_id": args.target, "n_epochs": args.epochs, "batch_size": args.batch_size})
    eval_m = res["evaluation"]
    print(f"=== Generative AI for Chemical Compound Discovery | Target: {res['target']['name']} ===")  # type: ignore[index]
    print(f"Backend: {res['runtime']['cheminformatics_backend']}")  # type: ignore[index]
    print(
        f"Validity: {eval_m['validity']:.1%} | Uniqueness: {eval_m['uniqueness']:.1%} | "  # type: ignore[index]
        f"Novelty: {eval_m['novelty']:.1%} | Safety Exclusions: {eval_m['safety_excluded_count']}"  # type: ignore[index]
    )
    print("\nTop 5 Candidates:")
    for c in res["candidates"][:5]:  # type: ignore[index]
        print(
            f"  #{c['rank']} {c['compound_id']} | Score={c['composite_score']:.3f} | "
            f"pIC50={c['binding']['predicted_pic50']} | SA={c['sa']['sa_score']} | "
            f"ADMET={c['admet']['admet_score']:.3f} | Patent={c['patent']['patent_flag']} | {c['smiles']}"
        )


if __name__ == "__main__":
    main()
