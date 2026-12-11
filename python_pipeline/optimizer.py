"""
Multi-Objective Reinforcement Learning (REINFORCE + Pareto Archive) Optimizer.

Simultaneously optimizes:
  1. Target protein binding affinity
  2. Synthetic accessibility
  3. ADMET drug-likeness & safety
  4. Patent landscape novelty
while enforcing strict exclusion of controlled substances and hazardous motifs.
"""

from __future__ import annotations

from typing import Dict, List, Set

from .data_loader import PATENT_REFERENCE_LIBRARY, TargetProfile
from .generator import SMILESGenerator
from .property_predictor import evaluate_all_properties
from .safety_filter import check_molecule_safety


def _is_dominated(a: Dict[str, float], b: Dict[str, float]) -> bool:
    """Return True if candidate a is Pareto-dominated by b across all 4 objectives."""
    keys = ("binding", "sa", "admet", "patent")
    return all(b[k] >= a[k] for k in keys) and any(b[k] > a[k] for k in keys)


class MultiObjectiveRLOptimizer:
    def __init__(
        self,
        target: TargetProfile,
        weights: Dict[str, float] | None = None,
        n_epochs: int = 6,
        batch_size: int = 18,
        temperature: float = 1.0,
        seed: int = 42,
    ):
        self.target = target
        self.weights = weights or {"binding": 0.35, "sa": 0.20, "admet": 0.25, "patent": 0.20}
        self.n_epochs = max(2, min(20, n_epochs))
        self.batch_size = max(8, min(64, batch_size))
        self.generator = SMILESGenerator(target=target, seed=seed, temperature=temperature)

    def run(self) -> Dict[str, object]:
        training_smiles: Set[str] = {r.canonical_smiles for r in self.target.bioactivity_records}
        patent_smiles: Set[str] = {p.smiles for p in PATENT_REFERENCE_LIBRARY}
        known_smiles = training_smiles | patent_smiles

        all_raw_generated: List[str] = []
        all_valid_smiles: List[str] = []
        safety_exclusions: List[Dict[str, object]] = []
        seen_excluded: Set[str] = set()
        candidates_by_smiles: Dict[str, Dict[str, object]] = {}
        epoch_history: List[Dict[str, object]] = []

        for epoch in range(self.n_epochs):
            batch = self.generator.sample_batch(self.batch_size, epoch=epoch)
            trajectories: List[Dict[str, object]] = []

            epoch_valid = 0
            epoch_unique_set: Set[str] = set()
            epoch_novel = 0
            epoch_rewards: List[float] = []
            epoch_bind: List[float] = []
            epoch_sa: List[float] = []
            epoch_admet: List[float] = []
            epoch_patent: List[float] = []

            for item in batch:
                smi = str(item["smiles"])
                all_raw_generated.append(smi)

                if not item["valid"]:
                    trajectories.append({"actions": item.get("actions"), "reward": -0.3})
                    continue

                epoch_valid += 1
                all_valid_smiles.append(smi)
                epoch_unique_set.add(smi)
                if smi not in known_smiles:
                    epoch_novel += 1

                # Controlled substance / toxin gate
                is_safe, exclusion = check_molecule_safety(smi)
                if not is_safe:
                    if exclusion is not None and smi not in seen_excluded:
                        seen_excluded.add(smi)
                        safety_exclusions.append(
                            {
                                "smiles": exclusion.smiles,
                                "matched_class": exclusion.matched_class,
                                "category": exclusion.category,
                                "reason": exclusion.reason,
                                "similarity": exclusion.similarity,
                                "epoch": epoch + 1,
                            }
                        )
                    trajectories.append({"actions": item.get("actions"), "reward": -1.0})
                    continue

                # Evaluate 4 criteria
                eval_res = evaluate_all_properties(smi, self.target, self.weights)
                if not eval_res.get("valid"):
                    trajectories.append({"actions": item.get("actions"), "reward": -0.2})
                    continue

                reward = float(eval_res["composite_score"])
                epoch_rewards.append(reward)
                epoch_bind.append(float(eval_res["binding"]["binding_score"]))  # type: ignore[index]
                epoch_sa.append(float(eval_res["sa"]["sa_normalized"]))  # type: ignore[index]
                epoch_admet.append(float(eval_res["admet"]["admet_score"]))  # type: ignore[index]
                epoch_patent.append(float(eval_res["patent"]["patent_novelty"]))  # type: ignore[index]

                trajectories.append({"actions": item.get("actions"), "reward": reward})

                if smi not in candidates_by_smiles:
                    eval_res["scaffold_name"] = item.get("scaffold_name", "De Novo Scaffold")
                    eval_res["discovered_epoch"] = epoch + 1
                    candidates_by_smiles[smi] = eval_res

            self.generator.update_policy(trajectories, lr=0.35, kl_beta=0.04)

            n_b = max(1, len(batch))
            n_r = max(1, len(epoch_rewards))
            epoch_history.append(
                {
                    "epoch": epoch + 1,
                    "mean_reward": round(sum(epoch_rewards) / n_r, 4),
                    "validity_rate": round(epoch_valid / n_b, 4),
                    "uniqueness_rate": round(len(epoch_unique_set) / max(1, epoch_valid), 4),
                    "novelty_rate": round(epoch_novel / max(1, epoch_valid), 4),
                    "mean_binding": round(sum(epoch_bind) / n_r, 4),
                    "mean_sa": round(sum(epoch_sa) / n_r, 4),
                    "mean_admet": round(sum(epoch_admet) / n_r, 4),
                    "mean_patent": round(sum(epoch_patent) / n_r, 4),
                }
            )

        ranked = sorted(
            candidates_by_smiles.values(),
            key=lambda c: float(c["composite_score"]),
            reverse=True,
        )

        # Assign IDs, ranks, and Pareto frontier flag
        obj_vectors = [
            {
                "binding": float(c["binding"]["binding_score"]),  # type: ignore[index]
                "sa": float(c["sa"]["sa_normalized"]),  # type: ignore[index]
                "admet": float(c["admet"]["admet_score"]),  # type: ignore[index]
                "patent": float(c["patent"]["patent_novelty"]),  # type: ignore[index]
            }
            for c in ranked
        ]

        for i, cand in enumerate(ranked):
            cand["rank"] = i + 1
            cand["compound_id"] = f"HF-{self.target.target_id[:4]}-{i + 1:03d}"
            vec_i = obj_vectors[i]
            cand["pareto_optimal"] = not any(
                i != j and _is_dominated(vec_i, obj_vectors[j])
                for j in range(len(obj_vectors))
            )

        return {
            "ranked_candidates": ranked,
            "all_raw_generated": all_raw_generated,
            "all_valid_smiles": all_valid_smiles,
            "safety_exclusions": safety_exclusions,
            "epoch_history": epoch_history,
        }
