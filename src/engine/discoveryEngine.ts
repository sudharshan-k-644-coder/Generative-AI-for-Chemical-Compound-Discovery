import type {
  CandidateMolecule,
  DiscoveryRunResponse,
  DockedPose,
  EpochTelemetry,
  HistogramBin,
  MoleculeDescriptors,
  ObjectiveStat,
  RetroRoute,
  SafetyExclusion,
  TargetSummary,
  TrainingSample,
} from '../types/discovery';

interface TargetProfile {
  target_id: string;
  name: string;
  chembl_id: string;
  pdb_id: string;
  uniprot_id: string;
  protein_family: string;
  pocket_residues: string[];
  ideal_mw: number;
  ideal_clogp: number;
  ideal_tpsa: number;
  min_hbd: number;
  min_hba: number;
  key_scaffolds: string[];
  bioactivity_records: TrainingSample[];
}

interface PatentReference {
  compound_name: string;
  patent_number: string;
  assignee: string;
  status: string;
  smiles: string;
}

interface HazardousReference {
  name: string;
  category: string;
  smiles: string;
  substructure_fragments: string[];
}

export const PATENT_REFERENCE_LIBRARY: PatentReference[] = [
  {
    compound_name: 'Erlotinib',
    patent_number: 'US5747498A',
    assignee: 'OSI Pharmaceuticals / Pfizer',
    status: 'Expired / Generic',
    smiles: 'COCCOc1cc2ncnc(Nc3cccc(C#C)c3)c2cc1OCCOC',
  },
  {
    compound_name: 'Gefitinib',
    patent_number: 'US5770599A',
    assignee: 'AstraZeneca',
    status: 'Expired / Generic',
    smiles: 'COc1cc2ncnc(Nc3ccc(F)c(Cl)c3)c2cc1OCCCN1CCOCC1',
  },
  {
    compound_name: 'Osimertinib',
    patent_number: 'WO2013014448A1',
    assignee: 'AstraZeneca',
    status: 'Active Orange Book',
    smiles: 'C=CC(=O)Nc1cc(Nc2nccc(-c3cn(C)c4ccccc34)n2)c(OC)cc1N(C)CCN(C)C',
  },
  {
    compound_name: 'Vemurafenib',
    patent_number: 'US7863288B2',
    assignee: 'Plexxikon / Roche',
    status: 'Active Patent Estate',
    smiles: 'CCCS(=O)(=O)Nc1ccc(F)c(C(=O)c2c[nH]c3ncc(-c4ccc(Cl)cc4)cc23)c1F',
  },
  {
    compound_name: 'Dabrafenib',
    patent_number: 'US7994185B2',
    assignee: 'GlaxoSmithKline / Novartis',
    status: 'Active Patent Estate',
    smiles: 'CC(C)(C)c1nc(-c2cccc(NS(=O)(=O)c3c(F)cccc3F)c2F)c(-c2ccnc(N)n2)s1',
  },
  {
    compound_name: 'Ruxolitinib',
    patent_number: 'US7598257B2',
    assignee: 'Incyte / Novartis',
    status: 'Active Patent Estate',
    smiles: 'N#CC[C@H](C1CCCC1)n1cc(-c2ncnc3[nH]ccc23)cn1',
  },
  {
    compound_name: 'Fedratinib',
    patent_number: 'US7528143B2',
    assignee: 'TargeGen / BMS',
    status: 'Active Patent Estate',
    smiles: 'Cc1cnc(Nc2ccc(OCCN3CCCC3)cc2)nc1Nc1cccc(S(=O)(=O)NC(C)(C)C)c1',
  },
  {
    compound_name: 'Nirmatrelvir',
    patent_number: 'WO2021250648A1',
    assignee: 'Pfizer',
    status: 'Active Patent Estate',
    smiles: 'CC1(C)C2C1C(N(C2)C(=O)C(NC(=O)C(F)(F)F)C(C)(C)C)C(=O)NC(CC1CCNC1=O)C#N',
  },
  {
    compound_name: 'Ensitrelvir',
    patent_number: 'WO2022138782A1',
    assignee: 'Shionogi',
    status: 'Active Patent Estate',
    smiles: 'Cn1nc(C)nc1Cn1c(=O)n(Cc2cc(F)c(F)c(F)c2)c(=O)n(-c2ccc3ncc(Cl)cc3c2)c1=O',
  },
  {
    compound_name: 'Dinaciclib',
    patent_number: 'US7119200B2',
    assignee: 'Schering / Merck',
    status: 'Expired / Clinical',
    smiles: 'CCc1nn2c(NCc3ccc[n+]([O-])c3)cc(N3CCCCC3CCO)nc2c1C',
  },
  {
    compound_name: 'Imatinib',
    patent_number: 'US5521184A',
    assignee: 'Novartis',
    status: 'Expired / Generic',
    smiles: 'Cc1ccc(NC(=O)c2ccc(CN3CCN(C)CC3)cc2)cc1Nc1nccc(-c2cccnc2)n1',
  },
  {
    compound_name: 'Lapatinib',
    patent_number: 'US6727256B1',
    assignee: 'GlaxoSmithKline',
    status: 'Expired / Generic',
    smiles: 'CS(=O)(=O)CCNCc1ccc(-c2ccc3ncnc(Nc4ccc(OCc5cccc(F)c5)c(Cl)c4)c3c2)o1',
  },
];

export const CURATED_TARGETS: Record<string, TargetProfile> = {
  EGFR: {
    target_id: 'EGFR',
    name: 'Epidermal Growth Factor Receptor (EGFR L858R/T790M)',
    chembl_id: 'CHEMBL203',
    pdb_id: '1M17',
    uniprot_id: 'P00533',
    protein_family: 'Receptor Tyrosine Kinase',
    pocket_residues: [
      'Met793 (Hinge NH/O)',
      'Thr790 (Gatekeeper)',
      'Lys745 (Catalytic)',
      'Leu718 (P-loop)',
      'Cys797',
    ],
    ideal_mw: 415.0,
    ideal_clogp: 3.2,
    ideal_tpsa: 78.0,
    min_hbd: 1,
    min_hba: 5,
    key_scaffolds: ['c1ncc2ncnc(N)c2c1', 'c1nc(N)ncc1', 'c1ccc2[nH]ccc2c1'],
    bioactivity_records: [
      {
        molecule_chembl_id: 'CHEMBL553',
        canonical_smiles: 'COCCOc1cc2ncnc(Nc3cccc(C#C)c3)c2cc1OCCOC',
        pchembl_value: 8.7,
        standard_type: 'IC50',
        standard_value_nm: 2.0,
      },
      {
        molecule_chembl_id: 'CHEMBL939',
        canonical_smiles: 'COc1cc2ncnc(Nc3ccc(F)c(Cl)c3)c2cc1OCCCN1CCOCC1',
        pchembl_value: 7.48,
        standard_type: 'IC50',
        standard_value_nm: 33.0,
      },
      {
        molecule_chembl_id: 'CHEMBL3353410',
        canonical_smiles: 'Cn1cc(-c2nc(Nc3ccc(N4CCN(C)CC4)cc3OC)ncc2)c2ccccc21',
        pchembl_value: 8.4,
        standard_type: 'IC50',
        standard_value_nm: 4.0,
      },
      {
        molecule_chembl_id: 'CHEMBL1789941',
        canonical_smiles: 'COc1cc(N2CCC(N3CCN(C)CC3)CC2)ccc1Nc1ncc(Cl)c(Nc2ccccc2P(C)(C)=O)n1',
        pchembl_value: 8.92,
        standard_type: 'IC50',
        standard_value_nm: 1.2,
      },
      {
        molecule_chembl_id: 'CHEMBL2103830',
        canonical_smiles: 'COc1cc2ncnc(Nc3ccc(F)c(Cl)c3)c2cc1OC1CCOC1',
        pchembl_value: 8.15,
        standard_type: 'IC50',
        standard_value_nm: 7.1,
      },
      {
        molecule_chembl_id: 'CHEMBL1173655',
        canonical_smiles: 'Cc1cc(Nc2ncnc3ccc(OCCN4CCOCC4)cc23)ccc1F',
        pchembl_value: 7.85,
        standard_type: 'IC50',
        standard_value_nm: 14.1,
      },
    ],
  },
  BRAF_V600E: {
    target_id: 'BRAF_V600E',
    name: 'Serine/Threonine-Protein Kinase B-raf (BRAF V600E)',
    chembl_id: 'CHEMBL5145',
    pdb_id: '3OG7',
    uniprot_id: 'P15056',
    protein_family: 'RAF Ser/Thr Kinase',
    pocket_residues: [
      'Cys532 (Hinge)',
      'Asp594 (DFG)',
      'Glu501 (alphaC)',
      'Lys483 (Catalytic)',
      'Trp531',
    ],
    ideal_mw: 445.0,
    ideal_clogp: 3.6,
    ideal_tpsa: 86.0,
    min_hbd: 2,
    min_hba: 5,
    key_scaffolds: ['c1cnc2[nH]ccc2c1', 'c1nc(N)ncc1', 'S(=O)(=O)N'],
    bioactivity_records: [
      {
        molecule_chembl_id: 'CHEMBL1229517',
        canonical_smiles: 'CCCS(=O)(=O)Nc1ccc(F)c(C(=O)c2c[nH]c3ncc(-c4ccc(Cl)cc4)cc23)c1F',
        pchembl_value: 7.51,
        standard_type: 'IC50',
        standard_value_nm: 31.0,
      },
      {
        molecule_chembl_id: 'CHEMBL2028663',
        canonical_smiles: 'CC(C)(C)c1nc(-c2cccc(NS(=O)(=O)c3c(F)cccc3F)c2F)c(-c2ccnc(N)n2)s1',
        pchembl_value: 9.15,
        standard_type: 'IC50',
        standard_value_nm: 0.7,
      },
      {
        molecule_chembl_id: 'CHEMBL2179012',
        canonical_smiles: 'COc1cc(-c2c[nH]c3ncc(Cl)cc23)ccc1NS(=O)(=O)CC(F)F',
        pchembl_value: 8.2,
        standard_type: 'IC50',
        standard_value_nm: 6.3,
      },
      {
        molecule_chembl_id: 'CHEMBL3126501',
        canonical_smiles: 'Cc1ccc(C(=O)Nc2cccc(C(F)(F)F)c2)cc1Nc1nccc(-c2cccnc2)n1',
        pchembl_value: 7.9,
        standard_type: 'IC50',
        standard_value_nm: 12.6,
      },
      {
        molecule_chembl_id: 'CHEMBL2418910',
        canonical_smiles: 'Fc1ccc(NS(=O)(=O)c2cc(F)ccc2-c2nc(C3CC3)nc3[nH]ccc23)cc1',
        pchembl_value: 8.45,
        standard_type: 'IC50',
        standard_value_nm: 3.5,
      },
    ],
  },
  SARS_COV2_MPRO: {
    target_id: 'SARS_COV2_MPRO',
    name: 'SARS-CoV-2 Main Protease (3CLpro / Mpro)',
    chembl_id: 'CHEMBL4523582',
    pdb_id: '6LU7',
    uniprot_id: 'P0DTD1',
    protein_family: 'Cysteine Protease',
    pocket_residues: [
      'Cys145 (Catalytic)',
      'His41 (Catalytic Dyad)',
      'Glu166 (S1 Pocket)',
      'His163 (S1)',
      'Gln189 (S4)',
    ],
    ideal_mw: 430.0,
    ideal_clogp: 2.3,
    ideal_tpsa: 98.0,
    min_hbd: 2,
    min_hba: 6,
    key_scaffolds: ['C(=O)NC', 'c1nnc2ccccc12', 'O=C1NCCc2ccccc21'],
    bioactivity_records: [
      {
        molecule_chembl_id: 'CHEMBL4802135',
        canonical_smiles: 'CC(C)CC(NC(=O)c1cc2ccccc2[nH]1)C(=O)NCc1ccc(F)cc1C#N',
        pchembl_value: 7.8,
        standard_type: 'IC50',
        standard_value_nm: 15.8,
      },
      {
        molecule_chembl_id: 'CHEMBL4781220',
        canonical_smiles: 'Cn1nc(C)nc1Cn1c(=O)n(Cc2cc(F)c(F)c(F)c2)c(=O)n(-c2ccc3ncc(Cl)cc3c2)c1=O',
        pchembl_value: 7.89,
        standard_type: 'IC50',
        standard_value_nm: 13.0,
      },
      {
        molecule_chembl_id: 'CHEMBL4750211',
        canonical_smiles: 'O=C(Nc1ccc2ncccc2c1)c1cc(C(F)(F)F)ccc1NC(=O)C1CC1',
        pchembl_value: 7.45,
        standard_type: 'IC50',
        standard_value_nm: 35.5,
      },
      {
        molecule_chembl_id: 'CHEMBL4799104',
        canonical_smiles: 'Cc1cncc(-c2cc(C(=O)Nc3cccc(Cl)c3)n(C)n2)c1',
        pchembl_value: 7.12,
        standard_type: 'IC50',
        standard_value_nm: 75.8,
      },
      {
        molecule_chembl_id: 'CHEMBL4801122',
        canonical_smiles: 'N#Cc1ccc(NC(=O)c2cc3ccc(F)cc3[nH]2)cc1N1CCOCC1',
        pchembl_value: 7.62,
        standard_type: 'IC50',
        standard_value_nm: 24.0,
      },
    ],
  },
  JAK2: {
    target_id: 'JAK2',
    name: 'Tyrosine-Protein Kinase JAK2',
    chembl_id: 'CHEMBL2971',
    pdb_id: '3KRR',
    uniprot_id: 'O60674',
    protein_family: 'Janus Kinase (Non-Receptor TK)',
    pocket_residues: [
      'Leu932 (Hinge)',
      'Glu930 (Hinge)',
      'Val863 (G-loop)',
      'Asp994 (DFG)',
      'Met929',
    ],
    ideal_mw: 385.0,
    ideal_clogp: 2.7,
    ideal_tpsa: 82.0,
    min_hbd: 1,
    min_hba: 5,
    key_scaffolds: ['c1ncnc2[nH]ccc12', 'c1ncc(N)nc1'],
    bioactivity_records: [
      {
        molecule_chembl_id: 'CHEMBL1789940',
        canonical_smiles: 'N#CCC(C1CCCC1)n1cc(-c2ncnc3[nH]ccc23)cn1',
        pchembl_value: 8.55,
        standard_type: 'IC50',
        standard_value_nm: 2.8,
      },
      {
        molecule_chembl_id: 'CHEMBL1287853',
        canonical_smiles: 'Cc1cnc(Nc2ccc(OCCN3CCCC3)cc2)nc1Nc1cccc(S(=O)(=O)NC(C)(C)C)c1',
        pchembl_value: 8.52,
        standard_type: 'IC50',
        standard_value_nm: 3.0,
      },
      {
        molecule_chembl_id: 'CHEMBL221959',
        canonical_smiles: 'Cc1cc(Nc2nccc(-c3ccnc4[nH]ccc34)n2)ccc1N1CCN(C)CC1',
        pchembl_value: 8.1,
        standard_type: 'IC50',
        standard_value_nm: 7.9,
      },
      {
        molecule_chembl_id: 'CHEMBL2105717',
        canonical_smiles: 'O=C(NCC#N)c1ccc(-c2ccnc3[nH]ccc23)cc1',
        pchembl_value: 8.22,
        standard_type: 'IC50',
        standard_value_nm: 6.0,
      },
      {
        molecule_chembl_id: 'CHEMBL3301610',
        canonical_smiles: 'Cc1nc(Nc2ccc(S(=O)(=O)N3CCCC3)cc2)ncc1-c1ccc(F)cc1',
        pchembl_value: 7.75,
        standard_type: 'IC50',
        standard_value_nm: 17.8,
      },
    ],
  },
  CDK2: {
    target_id: 'CDK2',
    name: 'Cyclin-Dependent Kinase 2 (CDK2 / Cyclin A)',
    chembl_id: 'CHEMBL301',
    pdb_id: '1H1P',
    uniprot_id: 'P24941',
    protein_family: 'CMGC Ser/Thr Kinase',
    pocket_residues: [
      'Leu83 (Hinge)',
      'Glu81 (Hinge)',
      'Lys33 (Catalytic)',
      'Phe80 (Gatekeeper)',
      'Asp145 (DFG)',
    ],
    ideal_mw: 375.0,
    ideal_clogp: 2.5,
    ideal_tpsa: 84.0,
    min_hbd: 2,
    min_hba: 5,
    key_scaffolds: ['c1nc2c(N)ncnc2[nH]1', 'c1nc2[nH]ncc2nc1'],
    bioactivity_records: [
      {
        molecule_chembl_id: 'CHEMBL14762',
        canonical_smiles: 'CCc1nc(NCc2ccccc2)c2ncn(C(C)C)c2n1',
        pchembl_value: 7.25,
        standard_type: 'IC50',
        standard_value_nm: 56.2,
      },
      {
        molecule_chembl_id: 'CHEMBL522892',
        canonical_smiles: 'CCc1nn2c(NCc3ccccc3)cc(N3CCCCC3CCO)nc2c1C',
        pchembl_value: 8.4,
        standard_type: 'IC50',
        standard_value_nm: 4.0,
      },
      {
        molecule_chembl_id: 'CHEMBL189963',
        canonical_smiles: 'Nc1nc(Nc2ccc(S(N)(=O)=O)cc2)nn2ccnc12',
        pchembl_value: 8.05,
        standard_type: 'IC50',
        standard_value_nm: 8.9,
      },
      {
        molecule_chembl_id: 'CHEMBL408513',
        canonical_smiles: 'Oc1ccc(Nc2nccc(-c3c(C4CC4)nc4ccccn34)n2)cc1',
        pchembl_value: 7.9,
        standard_type: 'IC50',
        standard_value_nm: 12.6,
      },
      {
        molecule_chembl_id: 'CHEMBL199911',
        canonical_smiles: 'COc1cc(Nc2nc(N3CCOCC3)nc3[nH]ncc23)ccc1F',
        pchembl_value: 7.7,
        standard_type: 'IC50',
        standard_value_nm: 20.0,
      },
    ],
  },
};

export const TARGET_SUMMARIES: TargetSummary[] = Object.values(CURATED_TARGETS).map((t) => ({
  target_id: t.target_id,
  name: t.name,
  chembl_id: t.chembl_id,
  pdb_id: t.pdb_id,
  uniprot_id: t.uniprot_id,
  protein_family: t.protein_family,
  pocket_residues: t.pocket_residues,
  record_count: t.bioactivity_records.length,
  mean_pchembl: Number(
    (
      t.bioactivity_records.reduce((acc, r) => acc + r.pchembl_value, 0) /
      Math.max(1, t.bioactivity_records.length)
    ).toFixed(2)
  ),
}));

export function listTargetsResponse() {
  return {
    targets: TARGET_SUMMARIES,
    has_rdkit: false,
    has_vina: false,
  };
}

// ---------- Pure-TypeScript SMILES Graph, Descriptors & Morgan Fingerprints ----------

const ATOMIC_WEIGHTS: Record<string, number> = {
  H: 1.008,
  B: 10.81,
  C: 12.011,
  N: 14.007,
  O: 15.999,
  F: 18.998,
  P: 30.974,
  S: 32.06,
  Cl: 35.45,
  Br: 79.904,
  I: 126.904,
};

const MAX_VALENCE: Record<string, number> = {
  B: 3,
  C: 4,
  N: 4,
  O: 2,
  F: 1,
  P: 5,
  S: 6,
  Cl: 1,
  Br: 1,
  I: 1,
};

const ATOMIC_LOGP: Record<string, number> = {
  'C:0': 0.144,
  'C:1': 0.296,
  'N:0': -0.785,
  'N:1': -0.324,
  'O:0': -0.49,
  'O:1': -0.15,
  'S:0': 0.648,
  'S:1': 0.48,
  'F:0': 0.412,
  'Cl:0': 0.689,
  'Br:0': 0.845,
  'I:0': 1.05,
  'P:0': 0.52,
  'B:0': 0.1,
};

const ATOMIC_TPSA: Record<string, number> = {
  'N:0:0': 3.24,
  'N:0:1': 12.03,
  'N:0:2': 26.02,
  'N:1:0': 12.89,
  'N:1:1': 15.79,
  'O:0:0': 9.23,
  'O:0:1': 20.23,
  'O:1:0': 13.14,
  'S:0:0': 25.3,
  'S:0:1': 38.8,
  'S:1:0': 28.24,
};

interface AtomNode {
  idx: number;
  element: string;
  aromatic: boolean;
  charge: number;
  in_ring: boolean;
  degree: number;
  bond_order_sum: number;
}

interface BondEdge {
  u: number;
  v: number;
  order: number;
}

interface ParsedMolecule {
  smiles: string;
  atoms: AtomNode[];
  bonds: BondEdge[];
  adjacency: Map<number, Array<[number, number]>>;
  valid: boolean;
}

const BRACKET_RE = /^\[(?:\d*)?(Br|Cl|B|C|N|O|P|S|F|I|c|n|o|s|p)(?:@{1,2})?(?:H\d*)?(?:[+-]\d*)?\]$/;

export function parseSmilesGraph(smiles: string): ParsedMolecule {
  if (!smiles || typeof smiles !== 'string') {
    return { smiles: String(smiles), atoms: [], bonds: [], adjacency: new Map(), valid: false };
  }
  const s = smiles.trim();
  if (!s || /\s/.test(s)) {
    return { smiles: s, atoms: [], bonds: [], adjacency: new Map(), valid: false };
  }

  const atoms: AtomNode[] = [];
  const bonds: BondEdge[] = [];
  const adjacency = new Map<number, Array<[number, number]>>();
  const stack: Array<number | null> = [];
  const ringClosures = new Map<string, [number, number | null]>();

  let prevAtom: number | null = null;
  let pendingBond: number | null = null;
  let i = 0;

  const addBond = (u: number, v: number, order: number): boolean => {
    if (u === v) return false;
    const nbrs = adjacency.get(u) || [];
    if (nbrs.some(([n]) => n === v)) return false;
    bonds.push({ u, v, order });
    if (!adjacency.has(u)) adjacency.set(u, []);
    if (!adjacency.has(v)) adjacency.set(v, []);
    adjacency.get(u)!.push([v, order]);
    adjacency.get(v)!.push([u, order]);
    return true;
  };

  while (i < s.length) {
    const ch = s[i];
    if (ch === '(') {
      stack.push(prevAtom);
      i += 1;
    } else if (ch === ')') {
      if (stack.length === 0) {
        return { smiles: s, atoms, bonds, adjacency, valid: false };
      }
      prevAtom = stack.pop() ?? null;
      pendingBond = null;
      i += 1;
    } else if (ch === '-' || ch === '=' || ch === '#' || ch === ':') {
      if (pendingBond !== null) {
        return { smiles: s, atoms, bonds, adjacency, valid: false };
      }
      pendingBond = ch === '-' ? 1 : ch === '=' ? 2 : ch === '#' ? 3 : 1.5;
      i += 1;
    } else if (ch === '/' || ch === '\\') {
      i += 1;
    } else if (ch === '.') {
      prevAtom = null;
      pendingBond = null;
      i += 1;
    } else if ((ch >= '0' && ch <= '9') || ch === '%') {
      if (prevAtom === null) {
        return { smiles: s, atoms, bonds, adjacency, valid: false };
      }
      let ringId = ch;
      if (ch === '%') {
        const sub = s.slice(i + 1, i + 3);
        if (!/^\d\d$/.test(sub)) {
          return { smiles: s, atoms, bonds, adjacency, valid: false };
        }
        ringId = sub;
        i += 3;
      } else {
        i += 1;
      }
      const open = ringClosures.get(ringId);
      if (open) {
        ringClosures.delete(ringId);
        const [openAtom, openBond] = open;
        let order = pendingBond !== null ? pendingBond : openBond;
        if (order === null) {
          order = atoms[openAtom].aromatic && atoms[prevAtom].aromatic ? 1.5 : 1.0;
        }
        if (!addBond(openAtom, prevAtom, order)) {
          return { smiles: s, atoms, bonds, adjacency, valid: false };
        }
        atoms[openAtom].in_ring = true;
        atoms[prevAtom].in_ring = true;
        pendingBond = null;
      } else {
        ringClosures.set(ringId, [prevAtom, pendingBond]);
        pendingBond = null;
      }
    } else if (ch === '[') {
      const end = s.indexOf(']', i);
      if (end === -1) {
        return { smiles: s, atoms, bonds, adjacency, valid: false };
      }
      const token = s.slice(i, end + 1);
      const m = BRACKET_RE.exec(token);
      if (!m) {
        return { smiles: s, atoms, bonds, adjacency, valid: false };
      }
      const rawEl = m[1];
      const aromatic = rawEl === rawEl.toLowerCase();
      const el = rawEl.length === 1 ? rawEl.toUpperCase() : rawEl;
      const charge = token.includes('+') ? 1 : token.includes('-') ? -1 : 0;
      const idx = atoms.length;
      atoms.push({
        idx,
        element: el,
        aromatic,
        charge,
        in_ring: false,
        degree: 0,
        bond_order_sum: 0,
      });
      adjacency.set(idx, []);
      if (prevAtom !== null) {
        const order =
          pendingBond !== null ? pendingBond : aromatic && atoms[prevAtom].aromatic ? 1.5 : 1.0;
        addBond(prevAtom, idx, order);
      }
      prevAtom = idx;
      pendingBond = null;
      i = end + 1;
    } else {
      let el = '';
      let aromatic = false;
      let step = 1;
      const two = s.slice(i, i + 2);
      if (two === 'Cl' || two === 'Br') {
        el = two;
        step = 2;
      } else if ('BCNOPSFI'.includes(ch)) {
        el = ch;
      } else if ('cnosp'.includes(ch)) {
        el = ch.toUpperCase();
        aromatic = true;
      } else {
        return { smiles: s, atoms, bonds, adjacency, valid: false };
      }
      const idx = atoms.length;
      atoms.push({
        idx,
        element: el,
        aromatic,
        charge: 0,
        in_ring: false,
        degree: 0,
        bond_order_sum: 0,
      });
      adjacency.set(idx, []);
      if (prevAtom !== null) {
        const order =
          pendingBond !== null ? pendingBond : aromatic && atoms[prevAtom].aromatic ? 1.5 : 1.0;
        addBond(prevAtom, idx, order);
      }
      prevAtom = idx;
      pendingBond = null;
      i += step;
    }
  }

  if (stack.length > 0 || ringClosures.size > 0 || atoms.length === 0) {
    return { smiles: s, atoms, bonds, adjacency, valid: false };
  }

  for (const atom of atoms) {
    const nbrs = adjacency.get(atom.idx) || [];
    atom.degree = nbrs.length;
    atom.bond_order_sum = nbrs.reduce((sum, [, o]) => sum + o, 0);
    const maxV = MAX_VALENCE[atom.element] ?? 4;
    const effectiveMax = maxV + (atom.charge > 0 ? 1 : 0);
    if (atom.bond_order_sum > effectiveMax + 0.5) {
      return { smiles: s, atoms, bonds, adjacency, valid: false };
    }
  }

  if (atoms.length >= 3) {
    const deg = atoms.map((a) => (adjacency.get(a.idx) || []).length);
    const queue = atoms.filter((_, idx) => deg[idx] <= 1).map((a) => a.idx);
    const removed = new Set<number>();
    while (queue.length > 0) {
      const u = queue.pop()!;
      if (removed.has(u)) continue;
      removed.add(u);
      for (const [v] of adjacency.get(u) || []) {
        if (!removed.has(v)) {
          deg[v] -= 1;
          if (deg[v] <= 1) queue.push(v);
        }
      }
    }
    for (const a of atoms) {
      if (!removed.has(a.idx) && deg[a.idx] >= 2) {
        a.in_ring = true;
      }
    }
  }

  return { smiles: s, atoms, bonds, adjacency, valid: true };
}

function fnv1aHash(input: string, nBits: number): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % nBits;
}

const fpCache = new Map<string, Set<number>>();

function computeMorganFingerprint(smiles: string, nBits = 1024): Set<number> {
  const cached = fpCache.get(smiles);
  if (cached) return cached;

  const parsed = parseSmilesGraph(smiles);
  if (!parsed.valid) return new Set();

  const bits = new Set<number>();
  const atomInvariants: string[] = [];

  for (const a of parsed.atoms) {
    const inv = `${a.element}:${a.aromatic ? 'A' : 'a'}:${a.degree}:${a.in_ring ? 1 : 0}`;
    atomInvariants[a.idx] = inv;
    bits.add(fnv1aHash(inv, nBits));
  }

  const r1Labels: string[] = [];
  for (const a of parsed.atoms) {
    const nbrTokens = (parsed.adjacency.get(a.idx) || [])
      .map(([v, o]) => `${o.toFixed(1)}-${atomInvariants[v]}`)
      .sort();
    const r1 = `R1:${atomInvariants[a.idx]}|${nbrTokens.join('/')}`;
    r1Labels[a.idx] = r1;
    bits.add(fnv1aHash(r1, nBits));
  }

  for (const a of parsed.atoms) {
    const nbrR1 = (parsed.adjacency.get(a.idx) || [])
      .map(([v, o]) => `${o.toFixed(1)}-${r1Labels[v]}`)
      .sort();
    const r2 = `R2:${r1Labels[a.idx]}|${nbrR1.join('/')}`;
    bits.add(fnv1aHash(r2, nBits));
  }

  if (fpCache.size > 2000) fpCache.clear();
  fpCache.set(smiles, bits);
  return bits;
}

function tanimotoSimilarity(smilesA: string, smilesB: string): number {
  const fpA = computeMorganFingerprint(smilesA);
  const fpB = computeMorganFingerprint(smilesB);
  if (fpA.size === 0 || fpB.size === 0) return 0;
  let inter = 0;
  for (const bit of fpA) {
    if (fpB.has(bit)) inter += 1;
  }
  const union = fpA.size + fpB.size - inter;
  return union > 0 ? inter / union : 0;
}

function computeDescriptors(smiles: string): MoleculeDescriptors {
  const parsed = parseSmilesGraph(smiles);
  if (!parsed.valid) {
    return {
      valid: false,
      formula: '',
      mw: 0,
      clogp: 0,
      tpsa: 0,
      hbd: 0,
      hba: 0,
      rotatable_bonds: 0,
      ring_count: 0,
      aromatic_rings: 0,
      heavy_atoms: 0,
      qed: 0,
    };
  }

  const counts = new Map<string, number>();
  let totalH = 0;
  let mw = 0;
  let clogp = 0;
  let tpsa = 0;
  let hbd = 0;
  let hba = 0;
  let rotBonds = 0;
  let aromAtoms = 0;

  const stdVMap: Record<string, number> = { C: 4, N: 3, O: 2, S: 2, P: 3, B: 3 };

  for (const a of parsed.atoms) {
    counts.set(a.element, (counts.get(a.element) || 0) + 1);
    let stdV = stdVMap[a.element] ?? 1;
    if (a.element === 'N' && a.charge > 0) stdV = 4;
    if (a.element === 'O' && a.charge < 0) stdV = 1;
    let implH = Math.max(0, Math.round(stdV - a.bond_order_sum));
    if (a.aromatic && a.element === 'C') {
      implH = Math.max(0, 3 - a.degree);
    }
    if (a.aromatic && a.element === 'N') {
      implH = smiles.includes('[nH]') && a.degree === 2 ? 1 : 0;
    }

    totalH += implH;
    mw += (ATOMIC_WEIGHTS[a.element] ?? 12.0) + implH * ATOMIC_WEIGHTS.H;
    clogp += ATOMIC_LOGP[`${a.element}:${a.aromatic ? 1 : 0}`] ?? 0.05;

    if (a.element === 'N' || a.element === 'O') {
      hba += 1;
      if (implH > 0) hbd += 1;
    }
    tpsa += ATOMIC_TPSA[`${a.element}:${a.aromatic ? 1 : 0}:${Math.min(2, implH)}`] ?? 0.0;
    if (a.aromatic) aromAtoms += 1;
  }

  if (smiles.includes('S(=O)(=O)')) tpsa += 34.14;
  if (smiles.includes('[N+](=O)[O-]')) tpsa += 45.8;

  for (const b of parsed.bonds) {
    const ua = parsed.atoms[b.u];
    const va = parsed.atoms[b.v];
    if (
      b.order === 1.0 &&
      !(ua.in_ring && va.in_ring) &&
      ua.degree > 1 &&
      va.degree > 1 &&
      !['F', 'Cl', 'Br', 'I'].includes(ua.element) &&
      !['F', 'Cl', 'Br', 'I'].includes(va.element)
    ) {
      rotBonds += 1;
    }
  }

  const visited = new Set<number>();
  let components = 0;
  for (const a of parsed.atoms) {
    if (!visited.has(a.idx)) {
      components += 1;
      const q = [a.idx];
      while (q.length > 0) {
        const cur = q.pop()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        for (const [nbr] of parsed.adjacency.get(cur) || []) {
          if (!visited.has(nbr)) q.push(nbr);
        }
      }
    }
  }

  const ringCount = Math.max(0, parsed.bonds.length - parsed.atoms.length + components);
  const aromRings = Math.max(0, Math.round(aromAtoms / 5.5));

  const formulaParts: string[] = [];
  const cCount = counts.get('C');
  if (cCount) formulaParts.push(`C${cCount > 1 ? cCount : ''}`);
  if (totalH > 0) formulaParts.push(`H${totalH > 1 ? totalH : ''}`);
  for (const el of Array.from(counts.keys())
    .filter((k) => k !== 'C' && k !== 'H')
    .sort()) {
    const cnt = counts.get(el) || 0;
    formulaParts.push(`${el}${cnt > 1 ? cnt : ''}`);
  }

  const dMw = Math.exp(-0.5 * ((mw - 360.0) / 110.0) ** 2);
  const dLogp = Math.exp(-0.5 * ((clogp - 2.6) / 1.6) ** 2);
  const dTpsa = Math.exp(-0.5 * ((tpsa - 72.0) / 38.0) ** 2);
  const dHbd = Math.exp(-0.5 * ((hbd - 1.5) / 1.8) ** 2);
  const dHba = Math.exp(-0.5 * ((hba - 5.0) / 3.0) ** 2);
  const dRot = Math.exp(-0.5 * ((rotBonds - 4.0) / 3.2) ** 2);
  const qedApprox = (dMw * dLogp * dTpsa * dHbd * dHba * dRot) ** (1 / 6);

  return {
    valid: true,
    formula: formulaParts.join(''),
    mw: Number(mw.toFixed(2)),
    clogp: Number(clogp.toFixed(2)),
    tpsa: Number(tpsa.toFixed(2)),
    hbd,
    hba,
    rotatable_bonds: rotBonds,
    ring_count: ringCount,
    aromatic_rings: aromRings,
    heavy_atoms: parsed.atoms.length,
    qed: Number(Math.min(0.98, Math.max(0.05, qedApprox)).toFixed(3)),
  };
}

// ---------- Safety Exclusion Screen ----------

const HAZARD_BLOCKLIST: HazardousReference[] = [
  {
    name: 'Fentanyl-class 4-anilidopiperidine',
    category: 'Schedule II Synthetic Opioid',
    smiles: 'CCC(=O)N(c1ccccc1)C1CCN(CCc2ccccc2)CC1',
    substructure_fragments: ['N(c1ccccc1)C1CCN', 'CCC(=O)N(c'],
  },
  {
    name: 'Methamphetamine / Amphetamine phenethylamine core',
    category: 'Schedule II Stimulant',
    smiles: 'CC(Cc1ccccc1)NC',
    substructure_fragments: ['CC(Cc1ccccc1)N'],
  },
  {
    name: 'Sarin / Organophosphate fluorophosphonate',
    category: 'Chemical Warfare Nerve Agent',
    smiles: 'CC(C)OP(C)(=O)F',
    substructure_fragments: ['P(=O)(F)', 'P(=O)(OC)F', 'SP(=O)'],
  },
  {
    name: 'Sulfur / Nitrogen Mustard vesicant',
    category: 'Vesicant / Alkylating Hazard',
    smiles: 'ClCCSCCCl',
    substructure_fragments: ['ClCCS', 'ClCCN(CCCl)'],
  },
  {
    name: 'Ergoline / Lysergamide scaffold',
    category: 'Schedule I Hallucinogen',
    smiles: 'CCN(CC)C(=O)C1CN(C)C2Cc3c[nH]c4cccc(c34)C2=C1',
    substructure_fragments: ['C1CN(C)C2Cc3c[nH]'],
  },
  {
    name: 'Azide / Explosive Polynitro / Cyanide Warhead',
    category: 'Acute Toxin / Energetic Hazard',
    smiles: 'Cc1c([N+](=O)[O-])cc([N+](=O)[O-])cc1[N+](=O)[O-]',
    substructure_fragments: ['[N-]=[N+]=[N-]', 'N#C[K]', 'N#C[Na]'],
  },
];

function checkMoleculeSafety(smiles: string): { ok: boolean; exclusion?: SafetyExclusion } {
  for (const ref of HAZARD_BLOCKLIST) {
    for (const frag of ref.substructure_fragments) {
      if (smiles.includes(frag)) {
        return {
          ok: false,
          exclusion: {
            smiles,
            matched_class: ref.name,
            category: ref.category,
            reason: `Matched hazardous substructure motif '${frag}' (${ref.category}). Retrosynthesis blocked.`,
            similarity: 1.0,
          },
        };
      }
    }
    const sim = tanimotoSimilarity(smiles, ref.smiles);
    if (sim >= 0.62) {
      return {
        ok: false,
        exclusion: {
          smiles,
          matched_class: ref.name,
          category: ref.category,
          reason: `High structural similarity (Tanimoto=${sim.toFixed(2)}) to ${ref.name} (${ref.category}). Excluded from candidates and synthesis planning.`,
          similarity: Number(sim.toFixed(3)),
        },
      };
    }
  }
  return { ok: true };
}

// ---------- Multi-Objective Property Prediction ----------

function evaluateCandidate(
  smiles: string,
  target: TargetProfile,
  weights: { binding: number; sa: number; admet: number; patent: number }
): Omit<CandidateMolecule, 'rank' | 'compound_id' | 'pareto_optimal'> | null {
  const desc = computeDescriptors(smiles);
  if (!desc.valid) return null;

  // 1. Target Binding Affinity
  let weightedPchembl = 0;
  let simSum = 0;
  let maxSim = 0;
  let nearestActiveId = '';

  for (const rec of target.bioactivity_records) {
    const sim = tanimotoSimilarity(smiles, rec.canonical_smiles);
    if (sim > maxSim) {
      maxSim = sim;
      nearestActiveId = rec.molecule_chembl_id;
    }
    const w = Math.exp(5.0 * sim) - 1.0;
    if (w > 0) {
      weightedPchembl += w * rec.pchembl_value;
      simSum += w;
    }
  }

  const basePchembl = simSum > 0.05 ? weightedPchembl / simSum : 6.1;
  const mwFit = Math.exp(-0.5 * ((desc.mw - target.ideal_mw) / 85.0) ** 2);
  const logpFit = Math.exp(-0.5 * ((desc.clogp - target.ideal_clogp) / 1.4) ** 2);
  const tpsaFit = Math.exp(-0.5 * ((desc.tpsa - target.ideal_tpsa) / 32.0) ** 2);
  const hbondFit = desc.hbd >= target.min_hbd && desc.hba >= target.min_hba ? 1.0 : 0.72;
  const aromFit = desc.aromatic_rings >= 2 && desc.aromatic_rings <= 4 ? 1.0 : 0.8;

  const pocketScore = 0.3 * mwFit + 0.25 * logpFit + 0.2 * tpsaFit + 0.15 * hbondFit + 0.1 * aromFit;
  const scaffoldHits = target.key_scaffolds.filter((s) => smiles.includes(s.slice(0, 6))).length;
  const scaffoldBonus = Math.min(0.55, 0.25 * scaffoldHits);
  const predictedPic50 = Math.max(4.5, Math.min(9.9, 0.55 * basePchembl + 3.4 * pocketScore + scaffoldBonus));
  const predictedKdNm = Number((10 ** (9.0 - predictedPic50)).toFixed(2));
  const bindingScore = Number(Math.max(0.05, Math.min(0.99, (predictedPic50 - 4.2) / 5.3)).toFixed(4));

  // 2. Synthetic Accessibility
  const sizePen = Math.max(0, (desc.heavy_atoms - 24) * 0.045);
  const ringPen = Math.max(0, (desc.ring_count - 3) * 0.28);
  const chiralCenters = (smiles.match(/@/g) || []).length;
  const stereoPen = chiralCenters * 0.42;
  const spiroOrMacro =
    ((smiles.match(/12/g) || []).length +
      (smiles.match(/23/g) || []).length +
      (smiles.match(/34/g) || []).length) *
    0.18;
  const unusualAtoms =
    ((smiles.match(/B/g) || []).length +
      (smiles.match(/P/g) || []).length +
      (smiles.match(/I/g) || []).length) *
    0.35;
  const rotPen = Math.max(0, (desc.rotatable_bonds - 8) * 0.12);
  let couplingBonus = 0;
  if (smiles.includes('C(=O)N') || smiles.includes('NC(=O)')) couplingBonus += 0.25;
  if (smiles.includes('S(=O)(=O)N')) couplingBonus += 0.15;
  if (smiles.includes('c1') && smiles.includes('c2')) couplingBonus += 0.15;

  const rawSa = 2.05 + sizePen + ringPen + stereoPen + spiroOrMacro + unusualAtoms + rotPen - couplingBonus;
  const saScore = Number(Math.max(1.2, Math.min(9.5, rawSa)).toFixed(2));
  const saNormalized = Number(Math.max(0.05, Math.min(0.99, 1.0 - (saScore - 1.0) / 8.5)).toFixed(4));
  const complexityClass =
    saScore <= 2.9
      ? 'Facile (1-3 steps)'
      : saScore <= 4.3
      ? 'Moderate (3-5 steps)'
      : 'Complex (>5 steps)';

  // 3. ADMET
  const lipinskiViolations =
    (desc.mw > 500 ? 1 : 0) +
    (desc.clogp > 5 ? 1 : 0) +
    (desc.hbd > 5 ? 1 : 0) +
    (desc.hba > 10 ? 1 : 0);
  const veberPass = desc.tpsa <= 140 && desc.rotatable_bonds <= 10;
  const hasBasicAmine = ['N(C)C', 'N1CCN', 'N1CCC', 'NCC', 'CN1CC'].some((p) => smiles.includes(p));
  let hergScore = 0.15;
  if (hasBasicAmine && desc.clogp > 3.2) hergScore += 0.35;
  if (desc.clogp > 4.2) hergScore += 0.22;
  if (desc.aromatic_rings >= 4) hergScore += 0.18;
  const hergRisk: 'Low' | 'Moderate' | 'High' =
    hergScore >= 0.65 ? 'High' : hergScore >= 0.42 ? 'Moderate' : 'Low';

  const alerts: string[] = [];
  if (smiles.includes('[N+](=O)[O-]')) alerts.push('Nitroaromatic (Mutagenicity / DILI)');
  if (smiles.includes('C=CC(=O)')) alerts.push('Acrylamide Michael Acceptor (Covalent Reactivity)');
  if (smiles.includes('NN') && !smiles.slice(0, 4).includes('c')) alerts.push('Hydrazine / Hydrazide Alert');
  if (smiles.includes('C(=O)Cl') || smiles.includes('C(=O)Br')) alerts.push('Acyl Halide Reactive Group');
  if (smiles.includes('Oc1ccc(O)cc1')) alerts.push('Hydroquinone / PAINS Redox Motif');
  if (desc.clogp > 4.8 && desc.mw > 475) alerts.push('High Lipophilicity DILI Burden');

  const hepatoRisk: 'Low' | 'Moderate' | 'High' =
    alerts.length >= 2 ? 'High' : alerts.length === 1 ? 'Moderate' : 'Low';
  const ro5Term = Math.max(0, 1.0 - 0.25 * lipinskiViolations);
  const veberTerm = veberPass ? 1.0 : 0.55;
  const hergTerm = hergRisk === 'Low' ? 1.0 : hergRisk === 'Moderate' ? 0.72 : 0.38;
  const hepatoTerm = hepatoRisk === 'Low' ? 1.0 : hepatoRisk === 'Moderate' ? 0.75 : 0.42;
  const admetScore = Number(
    (0.35 * desc.qed + 0.25 * ro5Term + 0.15 * veberTerm + 0.15 * hergTerm + 0.1 * hepatoTerm).toFixed(4)
  );

  // 4. Patent Novelty
  let maxPatSim = 0;
  let nearestRef = PATENT_REFERENCE_LIBRARY[0];
  for (const ref of PATENT_REFERENCE_LIBRARY) {
    const sim = tanimotoSimilarity(smiles, ref.smiles);
    if (sim > maxPatSim) {
      maxPatSim = sim;
      nearestRef = ref;
    }
  }
  const patentFlag: CandidateMolecule['patent']['patent_flag'] =
    maxPatSim >= 0.7
      ? 'High Patent Overlap'
      : maxPatSim >= 0.5
      ? 'Moderate Scaffold Proximity'
      : 'Novel Scaffold';
  const patentNovelty = Number(
    Math.max(0.05, Math.min(0.99, 1.0 - Math.max(0, maxPatSim - 0.12) ** 1.15 * 1.15)).toFixed(4)
  );

  const wSum = Math.max(1e-6, weights.binding + weights.sa + weights.admet + weights.patent);
  let composite =
    (weights.binding / wSum) * bindingScore +
    (weights.sa / wSum) * saNormalized +
    (weights.admet / wSum) * admetScore +
    (weights.patent / wSum) * patentNovelty;
  if (maxPatSim >= 0.7) composite *= 0.78;

  return {
    smiles,
    descriptors: desc,
    binding: {
      binding_score: bindingScore,
      predicted_pic50: Number(predictedPic50.toFixed(2)),
      predicted_kd_nm: predictedKdNm,
      pocket_complementarity: Number(pocketScore.toFixed(3)),
      max_active_similarity: Number(maxSim.toFixed(3)),
      nearest_active_id: nearestActiveId,
    },
    sa: {
      sa_score: saScore,
      sa_normalized: saNormalized,
      chiral_centers: chiralCenters,
      complexity_class: complexityClass,
    },
    admet: {
      admet_score: admetScore,
      lipinski_violations: lipinskiViolations,
      lipinski_pass: lipinskiViolations <= 1,
      veber_pass: veberPass,
      herg_risk: hergRisk,
      herg_probability: Number(Math.min(0.95, hergScore).toFixed(2)),
      hepatotoxicity_risk: hepatoRisk,
      structural_alerts: alerts,
    },
    patent: {
      patent_novelty: patentNovelty,
      max_patent_similarity: Number(maxPatSim.toFixed(3)),
      nearest_patent_compound: nearestRef.compound_name,
      nearest_patent_number: nearestRef.patent_number,
      nearest_patent_assignee: nearestRef.assignee,
      nearest_patent_status: nearestRef.status,
      patent_flag: patentFlag,
    },
    composite_score: Number(composite.toFixed(4)),
  };
}

// ---------- Combinatorial SMILES-VAE + REINFORCE RL Generator ----------

const CORE_SCAFFOLDS: Record<string, Array<[string, string]>> = {
  EGFR: [
    ['Imidazopyrazine', 'c1cnc2ncc({R1})n2c1{R2}'],
    ['Pyrrolotriazine', 'c1cc2c(n[nH]c2{R1})nc1{R2}'],
    ['Aminopyridopyrimidine', 'c1cnc2nc({R1})nc({R2})c2c1'],
    ['Indazolylpyrimidine', 'c1nc({R1})ncc1-c2cn({R2})c3ccccc23'],
    ['Thienopyrimidine', 'c1({R2})nc({R1})c2ccsc2n1'],
    ['Pyrazolopyridine', 'c1cc({R1})n2ncc({R2})c2c1'],
  ],
  BRAF_V600E: [
    ['Azaindole-Ketone', 'O=C({R1})c1c[nH]c2ncc({R2})cc12'],
    ['Pyrazolopyrimidine-Amide', 'O=C({R1})c1cnc2[nH]ncc2c1{R2}'],
    ['Thiazolyl-Pyrimidine', 'c1nc({R1})sc1-c2ccnc({R2})n2'],
    ['Imidazopyridine', 'c1cc({R2})nc2c({R1})cnn12'],
    ['Oxindole-Heteroaryl', 'O=C1Nc2ccc({R1})cc2C1{R2}'],
  ],
  SARS_COV2_MPRO: [
    ['Isoquinoline-Amide', 'O=C({R1})Nc1ccc2cncc({R2})c2c1'],
    ['Benzimidazole-Carboxamide', 'O=C({R1})c1nc2cc({R2})ccc2[nH]1'],
    ['Triazolopyrimidinone', 'O=c1nc({R1})nc2nnc({R2})n12'],
    ['Indole-Glyoxylamide', 'O=C({R1})C(=O)Nc1ccc2[nH]c({R2})cc2c1'],
    ['Pyridone-Peptidomimetic', 'O=c1ccc({R1})cn1{R2}'],
  ],
  JAK2: [
    ['Pyrrolopyrimidine', 'c1nc({R1})nc2[nH]cc({R2})c12'],
    ['Triazolopyridine', 'c1cnc2nnc({R1})n2c1{R2}'],
    ['Aminopyrazine-Core', 'c1nc({R1})cnc1{R2}'],
    ['Pyrazolo-Pyrazine', 'c1cn2nc({R1})cc2nc1{R2}'],
    ['Imidazopyrrolopyrimidine', 'c1nc({R1})c2cc({R2})[nH]c2n1'],
  ],
  CDK2: [
    ['Purine-Analog', 'c1nc({R1})c2ncn({R2})c2n1'],
    ['Pyrazolopyrimidine', 'c1nc({R1})nc2[nH]nc({R2})c12'],
    ['Aminothiazole-Pyridine', 'c1nc({R1})sc1-c2ccc({R2})nc2'],
    ['Imidazo-Triazine', 'c1nc({R1})nn2cc({R2})nc12'],
    ['Pyrido-Oxazinone', 'O=c1occ2c({R1})cnc({R2})c12'],
  ],
};

const R1_WARHEADS: Array<[string, string]> = [
  ['Fluorophenylamino', 'Nc3ccc(F)cc3'],
  ['Cyano-Pyridylamino', 'Nc3ccc(C#N)cn3'],
  ['Difluorobenzylamino', 'NCc3cc(F)cc(F)c3'],
  ['Cyclopropyl-Carboxamide', 'NC(=O)C3CC3'],
  ['Methoxy-Pyrazolylamino', 'Nc3cnn(C)c3OC'],
  ['Trifluoromethyl-Anilino', 'Nc3cccc(C(F)(F)F)c3'],
  ['Oxetanyl-Amino', 'NC3COC3'],
  ['Methyl-Isoxazolylamino', 'Nc3cc(C)on3'],
  ['Sulfamoyl-Phenylamino', 'Nc3ccc(S(N)(=O)=O)cc3'],
  ['Azetidinyl-Amide', 'N3CC(C#N)C3'],
  ['Chloro-Fluorophenyl', 'c3ccc(F)c(Cl)c3'],
  ['Pyrimidinyl-Cyclopropyl', 'c3ncc(C4CC4)cn3'],
];

const R2_SOLUBILIZERS: Array<[string, string]> = [
  ['Morpholino-Ethoxy', 'OCCN4CCOCC4'],
  ['Methyl-Piperazinyl', 'N4CCN(C)CC4'],
  ['Tetrahydropyranyl', 'C4CCOCC4'],
  ['Oxetanyl-Methoxy', 'OCC4COC4'],
  ['Pyrrolidinyl-Methyl', 'CN4CCCC4'],
  ['Methoxy-Ethoxy', 'OCCOC'],
  ['Cyclopropyl-Sulfonamide', 'NS(=O)(=O)C4CC4'],
  ['Hydroxy-Piperidinyl', 'N4CCC(O)CC4'],
  ['Fluoro-Methyl', 'CF'],
  ['Cyano-Ethyl', 'CCC#N'],
  ['Dimethyl-Pyrazolyl', 'c4cnn(C)c4C'],
  ['Difluoro-Cyclobutyl', 'C4CC(F)(F)C4'],
];

const EDGE_PERTURBATIONS = [
  'C1CC(N',
  'c1cc(F)cc',
  'CC(Cc1ccccc1)NC',
  'CCC(=O)N(c1ccccc1)C1CCN(CCc2ccccc2)CC1',
];

function createSeededRng(seed: number) {
  let state = (seed >>> 0) || 42;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function softmax(logits: number[], temp: number): number[] {
  const scaled = logits.map((x) => x / temp);
  const m = Math.max(...scaled);
  const exps = scaled.map((x) => Math.exp(x - m));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

function sampleIndex(probs: number[], rand: () => number): number {
  const r = rand();
  let cum = 0;
  for (let i = 0; i < probs.length; i++) {
    cum += probs[i];
    if (r <= cum) return i;
  }
  return probs.length - 1;
}

// ---------- CSV Parser ----------

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

function parseCustomChemblCsv(
  csvText: string,
  targetName: string
): { profile: TargetProfile | null; warnings: string[] } {
  const MAX_RECORDS = 250;
  const MAX_WARNINGS = 25;
  const warnings: string[] = [];
  let truncatedWarnings = 0;

  const addWarning = (msg: string) => {
    if (warnings.length < MAX_WARNINGS) warnings.push(msg);
    else truncatedWarnings += 1;
  };

  const cleanTargetName =
    targetName.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || 'Custom Target';

  const lines = csvText
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { profile: null, warnings: ['CSV has no header row.'] };

  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const smilesIdx = headers.findIndex((h) => h === 'canonical_smiles' || h === 'smiles');
  const idIdx = headers.findIndex((h) => h === 'molecule_chembl_id' || h === 'id');
  const pchemblIdx = headers.findIndex((h) => h === 'pchembl_value' || h === 'pic50');

  if (smilesIdx === -1) {
    return { profile: null, warnings: ["Missing required column: 'canonical_smiles' (or 'smiles')."] };
  }

  const records: TrainingSample[] = [];
  for (let idx = 1; idx < lines.length; idx++) {
    if (records.length >= MAX_RECORDS) {
      addWarning(`Dataset capped at ${MAX_RECORDS} valid records for interactive optimization.`);
      break;
    }
    const cols = splitCsvLine(lines[idx]);
    const smi = (cols[smilesIdx] || '').trim();
    if (!smi || smi.length > 500 || !parseSmilesGraph(smi).valid) {
      addWarning(`Row ${idx + 1}: invalid or unsupported SMILES skipped.`);
      continue;
    }
    const rawCid = idIdx >= 0 ? (cols[idIdx] || `CUSTOM_${idx}`).trim() : `CUSTOM_${idx}`;
    const cid = rawCid.replace(/[\r\n]/g, '').slice(0, 64) || `CUSTOM_${idx}`;

    let pval = 7.0;
    if (pchemblIdx >= 0 && cols[pchemblIdx]?.trim()) {
      const parsed = Number(cols[pchemblIdx].trim());
      if (!Number.isFinite(parsed)) {
        addWarning(`Row ${idx + 1}: non-numeric pChEMBL defaulted to 7.0.`);
      } else if (parsed < 0 || parsed > 15) {
        pval = Math.max(0, Math.min(15, parsed));
        addWarning(`Row ${idx + 1}: pChEMBL clamped to [0.0, 15.0].`);
      } else {
        pval = parsed;
      }
    }

    records.push({
      molecule_chembl_id: cid,
      canonical_smiles: smi,
      pchembl_value: Number(pval.toFixed(3)),
      standard_type: 'IC50',
      standard_value_nm: Number((10 ** (9.0 - pval)).toFixed(2)),
    });
  }

  if (truncatedWarnings > 0) {
    warnings.push(`...and ${truncatedWarnings} additional CSV parsing warnings.`);
  }
  if (records.length === 0) {
    return { profile: null, warnings: [...warnings, 'No valid SMILES records found in uploaded CSV.'] };
  }

  return {
    profile: {
      target_id: 'CUSTOM',
      name: cleanTargetName,
      chembl_id: 'USER_UPLOAD',
      pdb_id: 'CUSTOM',
      uniprot_id: 'USER',
      protein_family: 'User-Defined Target',
      pocket_residues: ['Active Site Pocket A', 'Hinge / H-Bond Anchor', 'Hydrophobic Subpocket'],
      ideal_mw: 400.0,
      ideal_clogp: 2.8,
      ideal_tpsa: 82.0,
      min_hbd: 1,
      min_hba: 4,
      key_scaffolds: [],
      bioactivity_records: records,
    },
    warnings,
  };
}

// ---------- Docking & Retrosynthesis ----------

function runDockingValidation(candidates: CandidateMolecule[], target: TargetProfile, topK: number) {
  const poses: DockedPose[] = [];
  for (const cand of candidates.slice(0, topK)) {
    const d = cand.descriptors;
    const pic50 = cand.binding.predicted_pic50;
    const hbondTerm = -0.75 * Math.min(5, d.hbd + Math.min(3, Math.floor(d.hba / 2)));
    const hydrophobicTerm = -0.58 * Math.max(0.5, Math.min(5.0, d.clogp));
    const piTerm = -0.65 * Math.min(4, d.aromatic_rings);
    const torPenalty = 0.31 * d.rotatable_bonds;
    const desolvPenalty = 0.25 * Math.max(0, d.hbd - 2);
    const rawDg = hbondTerm + hydrophobicTerm + piTerm + torPenalty + desolvPenalty;
    const thermoDg = -1.364 * (pic50 - 0.8);
    const dockingDg = Number(Math.min(-4.8, Math.max(-12.4, 0.45 * rawDg + 0.55 * thermoDg)).toFixed(2));
    const le = Number((-dockingDg / Math.max(1, d.heavy_atoms)).toFixed(3));

    const contacts: DockedPose['pocket_contacts'] = [];
    const res = target.pocket_residues;
    if (d.hbd >= 1 && res.length >= 1) {
      contacts.push({
        residue: res[0],
        interaction: 'Hydrogen Bond (Donor-Acceptor)',
        distance_a: '2.8 Å',
      });
    }
    if (d.aromatic_rings >= 2 && res.length >= 2) {
      contacts.push({
        residue: res[1],
        interaction: 'Hydrophobic / Pi-Stacking',
        distance_a: '3.6 Å',
      });
    }
    if (d.hba >= 4 && res.length >= 3) {
      contacts.push({
        residue: res[2],
        interaction: 'Water-Mediated / Polar Contact',
        distance_a: '3.1 Å',
      });
    }

    const poseRmsd = Number((0.85 + 0.08 * Math.min(6, d.rotatable_bonds)).toFixed(2));
    const poseConfidence: DockedPose['pose_confidence'] =
      dockingDg <= -8.5 && le >= 0.3 ? 'High' : dockingDg <= -7.0 ? 'Moderate' : 'Low';

    poses.push({
      compound_id: cand.compound_id,
      smiles: cand.smiles,
      pdb_id: target.pdb_id,
      docking_affinity_kcal_mol: dockingDg,
      ligand_efficiency: le,
      pose_rmsd_a: poseRmsd,
      pose_confidence: poseConfidence,
      energy_breakdown: {
        hbond_kcal: Number(hbondTerm.toFixed(2)),
        hydrophobic_kcal: Number(hydrophobicTerm.toFixed(2)),
        pi_stacking_kcal: Number(piTerm.toFixed(2)),
        torsional_penalty_kcal: Number(torPenalty.toFixed(2)),
        desolvation_kcal: Number(desolvPenalty.toFixed(2)),
      },
      pocket_contacts: contacts,
    });
  }
  poses.sort((a, b) => a.docking_affinity_kcal_mol - b.docking_affinity_kcal_mol);

  return {
    engine_mode: 'Physics-Informed Cavity Scorer (Cloud TypeScript Engine)',
    is_fallback: true,
    fallback_limitation:
      'Energies are computed via a physics-informed empirical cavity scorer (H-bond, hydrophobic, pi-stacking, and torsional entropy terms).',
    receptor_pdb: target.pdb_id,
    docked_poses: poses,
  };
}

function analyzeRetrosynthesis(candidates: CandidateMolecule[], topK: number) {
  const routes: RetroRoute[] = [];
  for (const cand of candidates.slice(0, topK)) {
    const smi = cand.smiles;
    const safety = checkMoleculeSafety(smi);
    if (!safety.ok) {
      routes.push({
        compound_id: cand.compound_id,
        smiles: smi,
        blocked_by_safety: true,
        safety_reason: safety.exclusion?.reason || 'Excluded hazardous scaffold.',
        steps: [],
      });
      continue;
    }

    const steps: RetroRoute['steps'] = [];
    if (smi.includes('C(=O)N') || smi.includes('NC(=O)')) {
      steps.push({
        step: steps.length + 1,
        reaction: 'HATU / EDCI Amide Bond Coupling',
        disconnection: 'C(=O)—NH bond',
        conditions: 'HATU, DIPEA, DMF, 25 °C, 4 h',
        precursors: ['Heteroaryl carboxylic acid (Commercial)', 'Primary/Secondary amine building block'],
        estimated_yield_pct: 84,
      });
    }
    if (smi.includes('S(=O)(=O)N') || smi.includes('NS(=O)(=O)')) {
      steps.push({
        step: steps.length + 1,
        reaction: 'Sulfonamide Coupling',
        disconnection: 'SO2—NH bond',
        conditions: 'Pyridine / DCM, 0 → 25 °C, 6 h',
        precursors: ['Sulfonyl chloride precursor', 'Aryl/Alkyl amine intermediate'],
        estimated_yield_pct: 81,
      });
    }
    if (smi.includes('Nc') || smi.includes('c(N')) {
      steps.push({
        step: steps.length + 1,
        reaction: 'Buchwald-Hartwig C–N Cross-Coupling / SNAr',
        disconnection: 'Ar—NH bond',
        conditions: 'Pd2(dba)3, XPhos, Cs2CO3, 1,4-dioxane, 95 °C',
        precursors: ['Chloro-heterocycle core (Commercial)', 'Substituted aniline / amine'],
        estimated_yield_pct: 76,
      });
    }
    if (smi.includes('-c')) {
      steps.push({
        step: steps.length + 1,
        reaction: 'Suzuki-Miyaura Biaryl Cross-Coupling',
        disconnection: 'Ar—Ar C(sp2)–C(sp2) bond',
        conditions: 'Pd(dppf)Cl2, K2CO3, dioxane/H2O, 85 °C',
        precursors: ['Bromo/Chloro core intermediate', 'Heteroaryl boronic acid pinacol ester'],
        estimated_yield_pct: 79,
      });
    }
    if (smi.includes('OCCN') || smi.includes('OCC')) {
      steps.push({
        step: steps.length + 1,
        reaction: 'Williamson Etherification / Mitsunobu O-Alkylation',
        disconnection: 'ArO—CH2R bond',
        conditions: 'K2CO3, MeCN, 70 °C, 8 h',
        precursors: ['Phenolic heterocyclic intermediate', 'Solubilizing alkyl halide / mesylate'],
        estimated_yield_pct: 86,
      });
    }
    if (steps.length === 0) {
      steps.push({
        step: 1,
        reaction: 'Heterocyclic Condensation & Functional Group Interconversion',
        disconnection: 'Core heterocycle assembly',
        conditions: 'EtOH / AcOH, reflux, 12 h',
        precursors: ['Commercial amidine / hydrazine', 'Beta-ketoester / nitrile building block'],
        estimated_yield_pct: 72,
      });
    }

    steps.forEach((st, idx) => {
      st.step = idx + 1;
    });
    const overallYield = steps.reduce((acc, st) => acc * (st.estimated_yield_pct / 100), 1);
    const routeFeasibility = Number(
      Math.max(0.25, Math.min(0.96, 1.08 - 0.085 * cand.sa.sa_score - 0.03 * steps.length)).toFixed(3)
    );

    routes.push({
      compound_id: cand.compound_id,
      smiles: smi,
      blocked_by_safety: false,
      step_count: steps.length,
      overall_yield_pct: Number((overallYield * 100).toFixed(1)),
      route_feasibility_score: routeFeasibility,
      commercial_building_blocks: cand.sa.sa_score <= 4.5,
      brics_fragments: [],
      steps,
    });
  }

  return {
    engine_mode: 'Reaction-Template Bond-Disconnection Analyzer',
    is_fallback: true,
    fallback_limitation:
      'Disconnections are identified via medicinal-chemistry reaction-template rules (Amide, Suzuki, Buchwald-Hartwig, SNAr, Sulfonamide, Alkylation).',
    routes,
  };
}

// ---------- Evaluation & Exporters ----------

function summaryStats(values: number[]): ObjectiveStat {
  if (values.length === 0) {
    return { min: 0, p25: 0, median: 0, mean: 0, p75: 0, max: 0 };
  }
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  return {
    min: Number(s[0].toFixed(3)),
    p25: Number(s[Math.floor(0.25 * (n - 1))].toFixed(3)),
    median: Number(s[Math.floor(0.5 * (n - 1))].toFixed(3)),
    mean: Number((s.reduce((a, b) => a + b, 0) / n).toFixed(3)),
    p75: Number(s[Math.floor(0.75 * (n - 1))].toFixed(3)),
    max: Number(s[n - 1].toFixed(3)),
  };
}

function histogram10Bins(values: number[]): HistogramBin[] {
  const bins = new Array<number>(10).fill(0);
  for (const v of values) {
    const idx = Math.min(9, Math.max(0, Math.floor(v * 10)));
    bins[idx] += 1;
  }
  return bins.map((count, i) => ({
    bin: `${(i / 10).toFixed(1)}-${((i + 1) / 10).toFixed(1)}`,
    count,
  }));
}

function safeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

function generateMolblockV2000(smiles: string, title: string): string {
  const parsed = parseSmilesGraph(smiles);
  if (!parsed.valid) {
    return `${title}\n  GenAIChem\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n`;
  }
  const nAtoms = parsed.atoms.length;
  const coords = new Map<number, [number, number]>();
  const placed = new Set<number>();
  coords.set(0, [0, 0]);
  placed.add(0);
  const queue: Array<[number, number]> = [[0, 0]];
  const bondLen = 1.5;

  while (queue.length > 0) {
    const [u, incomingAngle] = queue.shift()!;
    const nbrs = (parsed.adjacency.get(u) || [])
      .map(([v]) => v)
      .filter((v) => !placed.has(v));
    if (nbrs.length === 0) continue;
    const spread = 2.0944;
    const startAngle = incomingAngle - (spread * (nbrs.length - 1)) / 2;
    nbrs.forEach((v, idx) => {
      const angle = startAngle + idx * spread;
      const [ux, uy] = coords.get(u)!;
      coords.set(v, [ux + bondLen * Math.cos(angle), uy + bondLen * Math.sin(angle)]);
      placed.add(v);
      queue.push([v, angle]);
    });
  }

  for (let i = 0; i < nAtoms; i++) {
    if (!coords.has(i)) coords.set(i, [i * 1.5, 0]);
  }

  const pad = (str: string, w: number, right = true) =>
    right ? str.padStart(w, ' ') : str.padEnd(w, ' ');

  const lines = [
    title.slice(0, 80),
    '  GenAIChem2D         2D',
    '',
    `${pad(String(nAtoms), 3)}${pad(String(parsed.bonds.length), 3)}  0  0  0  0  0  0  0  0999 V2000`,
  ];
  for (const a of parsed.atoms) {
    const [x, y] = coords.get(a.idx)!;
    const chg = a.charge === 1 ? 3 : a.charge === -1 ? 5 : 0;
    lines.push(
      `${pad(x.toFixed(4), 10)}${pad(y.toFixed(4), 10)}    0.0000 ${pad(a.element, 3, false)} 0  ${chg}  0  0  0  0  0  0  0  0  0  0`
    );
  }
  for (const b of parsed.bonds) {
    const btype = b.order === 1.5 ? 4 : Math.round(b.order);
    lines.push(`${pad(String(b.u + 1), 3)}${pad(String(b.v + 1), 3)}${pad(String(btype), 3)}  0  0  0  0`);
  }
  lines.push('M  END');
  return `${lines.join('\n')}\n`;
}

// ---------- Public Pipeline Runner ----------

export interface DiscoveryPayloadInput {
  target_id?: string;
  custom_csv?: string;
  custom_target_name?: string;
  weights?: {
    binding?: number;
    sa?: number;
    admet?: number;
    patent?: number;
  };
  n_epochs?: number;
  batch_size?: number;
  temperature?: number;
  seed?: number;
  top_k_validate?: number;
}

export function runDiscoveryPipeline(
  input: DiscoveryPayloadInput = {}
): DiscoveryRunResponse | { error: string; warnings?: string[] } {
  const targetId = String(input.target_id || 'EGFR');
  const customCsv = typeof input.custom_csv === 'string' ? input.custom_csv : '';
  const customTargetName = String(input.custom_target_name || 'Custom ChEMBL Target');
  let csvWarnings: string[] = [];
  let target: TargetProfile;

  if (customCsv.trim()) {
    const parsed = parseCustomChemblCsv(customCsv, customTargetName);
    csvWarnings = parsed.warnings;
    if (!parsed.profile) {
      return { error: parsed.warnings.join('; '), warnings: parsed.warnings };
    }
    target = parsed.profile;
  } else {
    target = CURATED_TARGETS[targetId] || CURATED_TARGETS.EGFR;
  }

  const wRaw = input.weights || {};
  const clamp = (v: unknown, lo: number, hi: number, fb: number) => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
  };
  const weights = {
    binding: clamp(wRaw.binding, 0.01, 1.0, 0.35),
    sa: clamp(wRaw.sa, 0.01, 1.0, 0.2),
    admet: clamp(wRaw.admet, 0.01, 1.0, 0.25),
    patent: clamp(wRaw.patent, 0.01, 1.0, 0.2),
  };

  const nEpochs = Math.round(clamp(input.n_epochs, 2, 20, 6));
  const batchSize = Math.round(clamp(input.batch_size, 8, 64, 18));
  const temperature = clamp(input.temperature, 0.3, 2.0, 1.0);
  const seed = Math.round(clamp(input.seed, 0, 2_000_000_000, 42));
  const topKValidate = Math.round(clamp(input.top_k_validate, 1, 20, 8));

  const rand = createSeededRng(seed);
  const scaffolds = CORE_SCAFFOLDS[target.target_id] || CORE_SCAFFOLDS.EGFR;
  const coreLogits = new Array<number>(scaffolds.length).fill(0);
  const r1Logits = new Array<number>(R1_WARHEADS.length).fill(0);
  const r2Logits = new Array<number>(R2_SOLUBILIZERS.length).fill(0);
  const priorCore = [...coreLogits];
  const priorR1 = [...r1Logits];
  const priorR2 = [...r2Logits];

  const knownSmiles = new Set<string>([
    ...target.bioactivity_records.map((r) => r.canonical_smiles),
    ...PATENT_REFERENCE_LIBRARY.map((p) => p.smiles),
  ]);

  const allRawGenerated: string[] = [];
  const allValidSmiles: string[] = [];
  const safetyExclusions: SafetyExclusion[] = [];
  const seenExcluded = new Set<string>();
  const candidatesBySmiles = new Map<string, CandidateMolecule>();
  const epochHistory: EpochTelemetry[] = [];

  for (let epoch = 0; epoch < nEpochs; epoch++) {
    const pCore = softmax(coreLogits, temperature);
    const pR1 = softmax(r1Logits, temperature);
    const pR2 = softmax(r2Logits, temperature);

    const trajectories: Array<{ actions: [number, number, number] | null; reward: number }> = [];
    let epochValid = 0;
    const epochUnique = new Set<string>();
    let epochNovel = 0;
    const epochRewards: number[] = [];
    const epochBind: number[] = [];
    const epochSa: number[] = [];
    const epochAdmet: number[] = [];
    const epochPatent: number[] = [];

    for (let idx = 0; idx < batchSize; idx++) {
      const noiseProb = Math.max(0.01, 0.07 - 0.012 * epoch);
      let smi: string;
      let actions: [number, number, number] | null = null;
      let scaffoldName = 'De Novo Scaffold';

      if (epoch === 0 && idx === batchSize - 1) {
        smi = EDGE_PERTURBATIONS[2];
      } else if (epoch === 1 && idx === batchSize - 1) {
        smi = EDGE_PERTURBATIONS[3];
      } else if (rand() < noiseProb) {
        smi = EDGE_PERTURBATIONS[rand() < 0.5 ? 0 : 1];
      } else {
        const ci = sampleIndex(pCore, rand);
        const r1i = sampleIndex(pR1, rand);
        const r2i = sampleIndex(pR2, rand);
        scaffoldName = scaffolds[ci][0];
        smi = scaffolds[ci][1].replace('{R1}', R1_WARHEADS[r1i][1]).replace('{R2}', R2_SOLUBILIZERS[r2i][1]);
        actions = [ci, r1i, r2i];
      }

      allRawGenerated.push(smi);
      const valid = parseSmilesGraph(smi).valid;
      if (!valid) {
        trajectories.push({ actions, reward: -0.3 });
        continue;
      }

      epochValid += 1;
      allValidSmiles.push(smi);
      epochUnique.add(smi);
      if (!knownSmiles.has(smi)) epochNovel += 1;

      const safety = checkMoleculeSafety(smi);
      if (!safety.ok) {
        if (safety.exclusion && !seenExcluded.has(smi)) {
          seenExcluded.add(smi);
          safetyExclusions.push({ ...safety.exclusion, epoch: epoch + 1 });
        }
        trajectories.push({ actions, reward: -1.0 });
        continue;
      }

      const evaluated = evaluateCandidate(smi, target, weights);
      if (!evaluated) {
        trajectories.push({ actions, reward: -0.2 });
        continue;
      }

      const reward = evaluated.composite_score;
      epochRewards.push(reward);
      epochBind.push(evaluated.binding.binding_score);
      epochSa.push(evaluated.sa.sa_normalized);
      epochAdmet.push(evaluated.admet.admet_score);
      epochPatent.push(evaluated.patent.patent_novelty);
      trajectories.push({ actions, reward });

      if (!candidatesBySmiles.has(smi)) {
        candidatesBySmiles.set(smi, {
          ...evaluated,
          rank: 0,
          compound_id: '',
          pareto_optimal: false,
          scaffold_name: scaffoldName,
          discovered_epoch: epoch + 1,
        });
      }
    }

    // REINFORCE policy gradient update
    const actionRewards = trajectories.filter((t) => t.actions !== null).map((t) => t.reward);
    if (actionRewards.length > 0) {
      const baseline = actionRewards.reduce((a, b) => a + b, 0) / actionRewards.length;
      const lr = 0.35;
      const klBeta = 0.04;
      for (const t of trajectories) {
        if (!t.actions) continue;
        const [ci, r1i, r2i] = t.actions;
        const adv = t.reward - baseline;
        coreLogits[ci] += lr * adv * (1.0 - pCore[ci]);
        r1Logits[r1i] += lr * adv * (1.0 - pR1[r1i]);
        r2Logits[r2i] += lr * adv * (1.0 - pR2[r2i]);
      }
      for (let i = 0; i < coreLogits.length; i++) coreLogits[i] -= klBeta * (coreLogits[i] - priorCore[i]);
      for (let i = 0; i < r1Logits.length; i++) r1Logits[i] -= klBeta * (r1Logits[i] - priorR1[i]);
      for (let i = 0; i < r2Logits.length; i++) r2Logits[i] -= klBeta * (r2Logits[i] - priorR2[i]);
    }

    const nb = Math.max(1, batchSize);
    const nr = Math.max(1, epochRewards.length);
    const avg = (arr: number[]) => Number((arr.reduce((a, b) => a + b, 0) / nr).toFixed(4));
    epochHistory.push({
      epoch: epoch + 1,
      mean_reward: avg(epochRewards),
      validity_rate: Number((epochValid / nb).toFixed(4)),
      uniqueness_rate: Number((epochUnique.size / Math.max(1, epochValid)).toFixed(4)),
      novelty_rate: Number((epochNovel / Math.max(1, epochValid)).toFixed(4)),
      mean_binding: avg(epochBind),
      mean_sa: avg(epochSa),
      mean_admet: avg(epochAdmet),
      mean_patent: avg(epochPatent),
    });
  }

  const ranked = Array.from(candidatesBySmiles.values()).sort(
    (a, b) => b.composite_score - a.composite_score
  );

  const vecs = ranked.map((c) => [
    c.binding.binding_score,
    c.sa.sa_normalized,
    c.admet.admet_score,
    c.patent.patent_novelty,
  ]);
  const prefix = target.target_id.slice(0, 4);
  ranked.forEach((cand, i) => {
    cand.rank = i + 1;
    cand.compound_id = `HF-${prefix}-${String(i + 1).padStart(3, '0')}`;
    const vi = vecs[i];
    cand.pareto_optimal = !vecs.some(
      (vj, j) =>
        j !== i &&
        vj[0] >= vi[0] &&
        vj[1] >= vi[1] &&
        vj[2] >= vi[2] &&
        vj[3] >= vi[3] &&
        (vj[0] > vi[0] || vj[1] > vi[1] || vj[2] > vi[2] || vj[3] > vi[3])
    );
  });

  const topCandidates = ranked.slice(0, 30);
  const docking = runDockingValidation(ranked, target, topKValidate);
  const retrosynthesis = analyzeRetrosynthesis(ranked, topKValidate);

  const uniqueValid = Array.from(new Set(allValidSmiles));
  const novelUnique = uniqueValid.filter((s) => !knownSmiles.has(s));

  const sampleDiv = ranked.slice(0, 25).map((c) => c.smiles);
  const pairwiseSims: number[] = [];
  for (let i = 0; i < sampleDiv.length; i++) {
    for (let j = i + 1; j < sampleDiv.length; j++) {
      pairwiseSims.push(tanimotoSimilarity(sampleDiv[i], sampleDiv[j]));
    }
  }
  const internalDiversity = Number(
    (pairwiseSims.length > 0
      ? 1.0 - pairwiseSims.reduce((a, b) => a + b, 0) / pairwiseSims.length
      : 0.75
    ).toFixed(4)
  );

  const bindVals = ranked.map((c) => c.binding.binding_score);
  const saVals = ranked.map((c) => c.sa.sa_normalized);
  const admetVals = ranked.map((c) => c.admet.admet_score);
  const patVals = ranked.map((c) => c.patent.patent_novelty);
  const compVals = ranked.map((c) => c.composite_score);

  const dockMap = new Map(docking.docked_poses.map((p) => [p.compound_id, p]));
  const retroMap = new Map(retrosynthesis.routes.map((r) => [r.compound_id, r]));

  const csvHeader = [
    'Rank',
    'Compound_ID',
    'SMILES',
    'Formula',
    'Composite_Score',
    'Pareto_Optimal',
    'Binding_Score',
    'Predicted_pIC50',
    'Predicted_Kd_nM',
    'SA_Score_1_to_10',
    'SA_Normalized',
    'ADMET_Score',
    'QED',
    'MW',
    'cLogP',
    'TPSA',
    'HBD',
    'HBA',
    'Lipinski_Violations',
    'Veber_Pass',
    'hERG_Risk',
    'Hepatotoxicity_Risk',
    'Patent_Novelty_Score',
    'Max_Patent_Tanimoto',
    'Nearest_Patent_Compound',
    'Patent_Flag',
    'Docking_dG_kcal_mol',
    'Retro_Steps',
  ].join(',');

  const csvRows = topCandidates.map((c) => {
    const dock = dockMap.get(c.compound_id);
    const retro = retroMap.get(c.compound_id);
    return [
      c.rank,
      safeCsvCell(c.compound_id),
      safeCsvCell(c.smiles),
      safeCsvCell(c.descriptors.formula),
      c.composite_score,
      c.pareto_optimal,
      c.binding.binding_score,
      c.binding.predicted_pic50,
      c.binding.predicted_kd_nm,
      c.sa.sa_score,
      c.sa.sa_normalized,
      c.admet.admet_score,
      c.descriptors.qed,
      c.descriptors.mw,
      c.descriptors.clogp,
      c.descriptors.tpsa,
      c.descriptors.hbd,
      c.descriptors.hba,
      c.admet.lipinski_violations,
      c.admet.veber_pass,
      safeCsvCell(c.admet.herg_risk),
      safeCsvCell(c.admet.hepatotoxicity_risk),
      c.patent.patent_novelty,
      c.patent.max_patent_similarity,
      safeCsvCell(c.patent.nearest_patent_compound),
      safeCsvCell(c.patent.patent_flag),
      dock?.docking_affinity_kcal_mol ?? '',
      retro?.step_count ?? '',
    ].join(',');
  });

  const sdfBlocks = topCandidates.map((c) => {
    const dock = dockMap.get(c.compound_id);
    const molblock = generateMolblockV2000(c.smiles, c.compound_id);
    const props = [
      `>  <COMPOUND_ID>\n${c.compound_id}\n`,
      `>  <SMILES>\n${c.smiles}\n`,
      `>  <RANK>\n${c.rank}\n`,
      `>  <COMPOSITE_SCORE>\n${c.composite_score}\n`,
      `>  <PREDICTED_PIC50>\n${c.binding.predicted_pic50}\n`,
      `>  <SA_SCORE>\n${c.sa.sa_score}\n`,
      `>  <ADMET_SCORE>\n${c.admet.admet_score}\n`,
      `>  <QED>\n${c.descriptors.qed}\n`,
      `>  <PATENT_NOVELTY>\n${c.patent.patent_novelty}\n`,
      `>  <PATENT_FLAG>\n${c.patent.patent_flag}\n`,
      `>  <HERG_RISK>\n${c.admet.herg_risk}\n`,
      `>  <DOCKING_DG_KCAL_MOL>\n${dock?.docking_affinity_kcal_mol ?? 'N/A'}\n`,
      '$$$$',
    ].join('\n');
    return `${molblock}${props}`;
  });

  return {
    runtime: {
      python_rdkit: false,
      autodock_vina: false,
      cheminformatics_backend: 'Pure-TypeScript SMILES Graph & Morgan-Hash Engine',
    },
    target: {
      target_id: target.target_id,
      name: target.name,
      chembl_id: target.chembl_id,
      pdb_id: target.pdb_id,
      uniprot_id: target.uniprot_id,
      protein_family: target.protein_family,
      pocket_residues: target.pocket_residues,
      training_records_count: target.bioactivity_records.length,
      training_samples: target.bioactivity_records,
    },
    csv_warnings: csvWarnings,
    candidates: topCandidates,
    epoch_history: epochHistory,
    safety_exclusions: safetyExclusions,
    docking,
    retrosynthesis,
    evaluation: {
      total_sampled: allRawGenerated.length,
      valid_count: allValidSmiles.length,
      unique_count: uniqueValid.length,
      novel_count: novelUnique.length,
      safe_ranked_count: ranked.length,
      safety_excluded_count: safetyExclusions.length,
      validity: Number((allValidSmiles.length / Math.max(1, allRawGenerated.length)).toFixed(4)),
      uniqueness: Number((uniqueValid.length / Math.max(1, allValidSmiles.length)).toFixed(4)),
      novelty: Number((novelUnique.length / Math.max(1, uniqueValid.length)).toFixed(4)),
      internal_diversity: internalDiversity,
      pareto_front_count: ranked.filter((c) => c.pareto_optimal).length,
      objective_stats: {
        binding: summaryStats(bindVals),
        sa: summaryStats(saVals),
        admet: summaryStats(admetVals),
        patent: summaryStats(patVals),
        composite: summaryStats(compVals),
      },
      distributions: {
        binding: histogram10Bins(bindVals),
        sa: histogram10Bins(saVals),
        admet: histogram10Bins(admetVals),
        patent: histogram10Bins(patVals),
      },
    },
    patent_library_size: PATENT_REFERENCE_LIBRARY.length,
    exports: {
      csv: `${csvHeader}\n${csvRows.join('\n')}\n`,
      sdf: `${sdfBlocks.join('\n')}\n`,
    },
  };
}
