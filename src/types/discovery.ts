export interface TargetSummary {
  target_id: string;
  name: string;
  chembl_id: string;
  pdb_id: string;
  uniprot_id: string;
  protein_family: string;
  pocket_residues: string[];
  record_count: number;
  mean_pchembl: number;
}

export interface TrainingSample {
  molecule_chembl_id: string;
  canonical_smiles: string;
  pchembl_value: number;
  standard_type: string;
  standard_value_nm: number;
}

export interface MoleculeDescriptors {
  valid: boolean;
  formula: string;
  mw: number;
  clogp: number;
  tpsa: number;
  hbd: number;
  hba: number;
  rotatable_bonds: number;
  ring_count: number;
  aromatic_rings: number;
  heavy_atoms: number;
  qed: number;
}

export interface CandidateMolecule {
  rank: number;
  compound_id: string;
  smiles: string;
  scaffold_name?: string;
  discovered_epoch?: number;
  pareto_optimal: boolean;
  composite_score: number;
  descriptors: MoleculeDescriptors;
  binding: {
    binding_score: number;
    predicted_pic50: number;
    predicted_kd_nm: number;
    pocket_complementarity: number;
    max_active_similarity: number;
    nearest_active_id: string;
  };
  sa: {
    sa_score: number;
    sa_normalized: number;
    chiral_centers: number;
    complexity_class: string;
  };
  admet: {
    admet_score: number;
    lipinski_violations: number;
    lipinski_pass: boolean;
    veber_pass: boolean;
    herg_risk: 'Low' | 'Moderate' | 'High';
    herg_probability: number;
    hepatotoxicity_risk: 'Low' | 'Moderate' | 'High';
    structural_alerts: string[];
  };
  patent: {
    patent_novelty: number;
    max_patent_similarity: number;
    nearest_patent_compound: string;
    nearest_patent_number: string;
    nearest_patent_assignee: string;
    nearest_patent_status: string;
    patent_flag: 'Novel Scaffold' | 'Moderate Scaffold Proximity' | 'High Patent Overlap';
  };
}

export interface EpochTelemetry {
  epoch: number;
  mean_reward: number;
  validity_rate: number;
  uniqueness_rate: number;
  novelty_rate: number;
  mean_binding: number;
  mean_sa: number;
  mean_admet: number;
  mean_patent: number;
}

export interface SafetyExclusion {
  smiles: string;
  matched_class: string;
  category: string;
  reason: string;
  similarity: number;
  epoch?: number;
}

export interface DockedPose {
  compound_id: string;
  smiles: string;
  pdb_id: string;
  docking_affinity_kcal_mol: number;
  ligand_efficiency: number;
  pose_rmsd_a: number;
  pose_confidence: 'High' | 'Moderate' | 'Low';
  energy_breakdown: {
    hbond_kcal: number;
    hydrophobic_kcal: number;
    pi_stacking_kcal: number;
    torsional_penalty_kcal: number;
    desolvation_kcal: number;
  };
  pocket_contacts: Array<{
    residue: string;
    interaction: string;
    distance_a: string;
  }>;
}

export interface RetroRoute {
  compound_id: string;
  smiles: string;
  blocked_by_safety: boolean;
  safety_reason?: string;
  step_count?: number;
  overall_yield_pct?: number;
  route_feasibility_score?: number;
  commercial_building_blocks?: boolean;
  brics_fragments?: string[];
  steps: Array<{
    step: number;
    reaction: string;
    disconnection: string;
    conditions: string;
    precursors: string[];
    estimated_yield_pct: number;
  }>;
}

export interface ObjectiveStat {
  min: number;
  p25: number;
  median: number;
  mean: number;
  p75: number;
  max: number;
}

export interface HistogramBin {
  bin: string;
  count: number;
}

export interface DiscoveryRunResponse {
  runtime: {
    python_rdkit: boolean;
    autodock_vina: boolean;
    cheminformatics_backend: string;
  };
  target: {
    target_id: string;
    name: string;
    chembl_id: string;
    pdb_id: string;
    uniprot_id: string;
    protein_family: string;
    pocket_residues: string[];
    training_records_count: number;
    training_samples: TrainingSample[];
  };
  csv_warnings: string[];
  candidates: CandidateMolecule[];
  epoch_history: EpochTelemetry[];
  safety_exclusions: SafetyExclusion[];
  docking: {
    engine_mode: string;
    is_fallback: boolean;
    fallback_limitation: string | null;
    receptor_pdb: string;
    docked_poses: DockedPose[];
  };
  retrosynthesis: {
    engine_mode: string;
    is_fallback: boolean;
    fallback_limitation: string | null;
    routes: RetroRoute[];
  };
  evaluation: {
    total_sampled: number;
    valid_count: number;
    unique_count: number;
    novel_count: number;
    safe_ranked_count: number;
    safety_excluded_count: number;
    validity: number;
    uniqueness: number;
    novelty: number;
    internal_diversity: number;
    pareto_front_count: number;
    objective_stats: {
      binding: ObjectiveStat;
      sa: ObjectiveStat;
      admet: ObjectiveStat;
      patent: ObjectiveStat;
      composite: ObjectiveStat;
    };
    distributions: {
      binding: HistogramBin[];
      sa: HistogramBin[];
      admet: HistogramBin[];
      patent: HistogramBin[];
    };
  };
  patent_library_size: number;
  exports: {
    csv: string;
    sdf: string;
  };
}

export interface ResearchTimelineStep {
  type: string;
  text: string;
  queries?: string[];
  urls?: Array<{ title?: string; url: string }>;
}

export interface ResearchImageItem {
  mimeType: string;
  data: string;
}

export interface ResearchPollResponse {
  id: string;
  mode?: 'fast' | 'deep';
  status: string;
  error: unknown;
  timeline: ResearchTimelineStep[];
  fullOutput: string;
  citations: Array<{ title: string; url: string }>;
  images?: ResearchImageItem[];
}

export interface DiscoveryHistoryEntry {
  id: string;
  kind: 'discovery';
  createdAt: string;
  targetId: string;
  targetName: string;
  chemblId: string;
  pdbId: string;
  weights: {
    binding: number;
    sa: number;
    admet: number;
    patent: number;
  };
  epochs: number;
  batchSize: number;
  temperature: number;
  topCompoundId: string;
  topScore: number;
  candidateCount: number;
  result: DiscoveryRunResponse;
}

export interface DeepResearchHistoryEntry {
  id: string;
  kind: 'deep_research';
  createdAt: string;
  query: string;
  targetName: string;
  mode?: 'fast' | 'deep';
  status: string;
  interactionId: string | null;
  timeline: ResearchTimelineStep[];
  fullOutput: string;
  citations: Array<{ title: string; url: string }>;
  images?: ResearchImageItem[];
  errorMsg: string | null;
}

export type ResearchHistoryEntry = DiscoveryHistoryEntry | DeepResearchHistoryEntry;
