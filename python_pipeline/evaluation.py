"""
Generative Model Evaluation Module.

Computes benchmark generative chemistry metrics:
  - Validity: fraction of generated SMILES passing chemical graph & valence checks
  - Uniqueness: fraction of valid SMILES that are unique canonical molecules
  - Novelty: fraction of unique valid SMILES absent from ChEMBL training & patent sets
  - Internal Diversity: 1 - mean pairwise Morgan Tanimoto similarity
  - Score Distributions: summary quantiles and 10-bin histograms across all 4 objectives
"""

from __future__ import annotations

from typing import Dict, List, Set

from .chem_utils import tanimoto_similarity
from .data_loader import PATENT_REFERENCE_LIBRARY, TargetProfile


def _histogram_10_bins(values: List[float]) -> List[Dict[str, object]]:
    bins = [0] * 10
    for v in values:
        idx = min(9, max(0, int(v * 10)))
        bins[idx] += 1
    return [
        {"bin": f"{i / 10:.1f}-{(i + 1) / 10:.1f}", "count": bins[i]}
        for i in range(10)
    ]


def _summary_stats(values: List[float]) -> Dict[str, float]:
    if not values:
        return {"min": 0.0, "p25": 0.0, "median": 0.0, "mean": 0.0, "p75": 0.0, "max": 0.0}
    s = sorted(values)
    n = len(s)
    return {
        "min": round(s[0], 3),
        "p25": round(s[int(0.25 * (n - 1))], 3),
        "median": round(s[int(0.50 * (n - 1))], 3),
        "mean": round(sum(s) / n, 3),
        "p75": round(s[int(0.75 * (n - 1))], 3),
        "max": round(s[-1], 3),
    }


def evaluate_generation_run(
    all_raw_generated: List[str],
    all_valid_smiles: List[str],
    ranked_candidates: List[Dict[str, object]],
    safety_exclusions: List[Dict[str, object]],
    target: TargetProfile,
) -> Dict[str, object]:
    total_generated = max(1, len(all_raw_generated))
    valid_count = len(all_valid_smiles)
    unique_valid = list(dict.fromkeys(all_valid_smiles))

    known: Set[str] = {r.canonical_smiles for r in target.bioactivity_records} | {
        p.smiles for p in PATENT_REFERENCE_LIBRARY
    }
    novel_unique = [s for s in unique_valid if s not in known]

    validity = round(valid_count / total_generated, 4)
    uniqueness = round(len(unique_valid) / max(1, valid_count), 4)
    novelty = round(len(novel_unique) / max(1, len(unique_valid)), 4)

    # Internal diversity on top 25 unique candidates
    sample_div = [str(c["smiles"]) for c in ranked_candidates[:25]]
    pairwise_sims: List[float] = []
    for i in range(len(sample_div)):
        for j in range(i + 1, len(sample_div)):
            pairwise_sims.append(tanimoto_similarity(sample_div[i], sample_div[j]))
    internal_diversity = round(
        1.0 - (sum(pairwise_sims) / len(pairwise_sims)) if pairwise_sims else 0.75,
        4,
    )

    binding_vals = [float(c["binding"]["binding_score"]) for c in ranked_candidates]  # type: ignore[index]
    sa_vals = [float(c["sa"]["sa_normalized"]) for c in ranked_candidates]  # type: ignore[index]
    admet_vals = [float(c["admet"]["admet_score"]) for c in ranked_candidates]  # type: ignore[index]
    patent_vals = [float(c["patent"]["patent_novelty"]) for c in ranked_candidates]  # type: ignore[index]
    composite_vals = [float(c["composite_score"]) for c in ranked_candidates]

    return {
        "total_sampled": len(all_raw_generated),
        "valid_count": valid_count,
        "unique_count": len(unique_valid),
        "novel_count": len(novel_unique),
        "safe_ranked_count": len(ranked_candidates),
        "safety_excluded_count": len(safety_exclusions),
        "validity": validity,
        "uniqueness": uniqueness,
        "novelty": novelty,
        "internal_diversity": internal_diversity,
        "pareto_front_count": sum(1 for c in ranked_candidates if c.get("pareto_optimal")),
        "objective_stats": {
            "binding": _summary_stats(binding_vals),
            "sa": _summary_stats(sa_vals),
            "admet": _summary_stats(admet_vals),
            "patent": _summary_stats(patent_vals),
            "composite": _summary_stats(composite_vals),
        },
        "distributions": {
            "binding": _histogram_10_bins(binding_vals),
            "sa": _histogram_10_bins(sa_vals),
            "admet": _histogram_10_bins(admet_vals),
            "patent": _histogram_10_bins(patent_vals),
        },
    }
