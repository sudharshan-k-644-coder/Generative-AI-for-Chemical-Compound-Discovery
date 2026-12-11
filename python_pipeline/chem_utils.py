"""
Cheminformatics utilities with automatic RDKit backend and a deterministic
pure-Python SMILES graph, descriptor, Morgan-hash fingerprint, and SDF engine.

When RDKit (`rdkit.Chem`) is installed in the environment, all descriptors,
canonicalization, Morgan fingerprints, and 2D/3D conformers delegate to RDKit.
When running in constrained environments without compiled C++ wheels (such as
base Python containers), the pure-Python molecular graph engine executes full
SMILES parsing, valence checking, Wildman-Crippen-style cLogP, Ertl TPSA,
circular radius-2 fingerprints, Tanimoto similarity, and V2000 SDF generation.
"""

from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set, Tuple

try:
    from rdkit import Chem, DataStructs
    from rdkit.Chem import AllChem, Descriptors, QED, rdMolDescriptors

    HAS_RDKIT = True
except ImportError:
    HAS_RDKIT = False


ATOMIC_WEIGHTS: Dict[str, float] = {
    "H": 1.008,
    "B": 10.81,
    "C": 12.011,
    "N": 14.007,
    "O": 15.999,
    "F": 18.998,
    "P": 30.974,
    "S": 32.06,
    "Cl": 35.45,
    "Br": 79.904,
    "I": 126.904,
}

# Approximate neutral standard valences
MAX_VALENCE: Dict[str, int] = {
    "B": 3,
    "C": 4,
    "N": 4,  # allows quaternary / nitro
    "O": 2,
    "F": 1,
    "P": 5,
    "S": 6,
    "Cl": 1,
    "Br": 1,
    "I": 1,
}

# Wildman-Crippen inspired atomic LogP contributions
ATOMIC_LOGP: Dict[Tuple[str, bool], float] = {
    ("C", False): 0.144,
    ("C", True): 0.296,
    ("N", False): -0.785,
    ("N", True): -0.324,
    ("O", False): -0.490,
    ("O", True): -0.150,
    ("S", False): 0.648,
    ("S", True): 0.480,
    ("F", False): 0.412,
    ("Cl", False): 0.689,
    ("Br", False): 0.845,
    ("I", False): 1.050,
    ("P", False): 0.520,
    ("B", False): 0.100,
}

# Ertl TPSA atomic contributions (approximate topological polar surface area)
ATOMIC_TPSA: Dict[Tuple[str, bool, int], float] = {
    ("N", False, 0): 3.24,
    ("N", False, 1): 12.03,
    ("N", False, 2): 26.02,
    ("N", True, 0): 12.89,
    ("N", True, 1): 15.79,
    ("O", False, 0): 9.23,
    ("O", False, 1): 20.23,
    ("O", True, 0): 13.14,
    ("S", False, 0): 25.30,
    ("S", False, 1): 38.80,
    ("S", True, 0): 28.24,
}


@dataclass
class AtomNode:
    idx: int
    element: str
    aromatic: bool = False
    charge: int = 0
    explicit_h: Optional[int] = None
    in_ring: bool = False
    degree: int = 0
    bond_order_sum: float = 0.0


@dataclass
class BondEdge:
    u: int
    v: int
    order: float  # 1.0, 1.5 (aromatic), 2.0, 3.0


@dataclass
class ParsedMolecule:
    smiles: str
    atoms: List[AtomNode] = field(default_factory=list)
    bonds: List[BondEdge] = field(default_factory=list)
    adjacency: Dict[int, List[Tuple[int, float]]] = field(default_factory=dict)
    valid: bool = True
    error: Optional[str] = None


_BRACKET_RE = re.compile(
    r"^\[(?:\d*)?(Br|Cl|B|C|N|O|P|S|F|I|c|n|o|s|p)(?:@{1,2})?(?:H\d*)?(?:[+-]\d*)?\]$"
)


def parse_smiles_graph(smiles: str) -> ParsedMolecule:
    """Parse a SMILES string into an explicit molecular graph and check valence."""
    if not smiles or not isinstance(smiles, str):
        return ParsedMolecule(smiles=str(smiles), valid=False, error="Empty SMILES")
    s = smiles.strip()
    if any(ch.isspace() for ch in s):
        return ParsedMolecule(smiles=s, valid=False, error="Whitespace in SMILES")

    atoms: List[AtomNode] = []
    bonds: List[BondEdge] = []
    adjacency: Dict[int, List[Tuple[int, float]]] = {}
    stack: List[Optional[int]] = []
    ring_closures: Dict[str, Tuple[int, Optional[float]]] = {}

    prev_atom: Optional[int] = None
    pending_bond: Optional[float] = None
    i = 0
    n = len(s)

    def add_bond(u: int, v: int, order: float) -> bool:
        if u == v:
            return False
        for nbr, _ in adjacency.get(u, []):
            if nbr == v:
                return False
        bonds.append(BondEdge(u=u, v=v, order=order))
        adjacency.setdefault(u, []).append((v, order))
        adjacency.setdefault(v, []).append((u, order))
        return True

    while i < n:
        ch = s[i]
        if ch == "(":
            stack.append(prev_atom)
            i += 1
        elif ch == ")":
            if not stack:
                return ParsedMolecule(smiles=s, valid=False, error="Unmatched ')'")
            prev_atom = stack.pop()
            pending_bond = None
            i += 1
        elif ch in "-=#:":
            if pending_bond is not None:
                return ParsedMolecule(smiles=s, valid=False, error="Consecutive bond symbols")
            pending_bond = {"-": 1.0, "=": 2.0, "#": 3.0, ":": 1.5}[ch]
            i += 1
        elif ch in "/\\":
            i += 1
        elif ch == ".":
            prev_atom = None
            pending_bond = None
            i += 1
        elif ch.isdigit() or ch == "%":
            if prev_atom is None:
                return ParsedMolecule(smiles=s, valid=False, error="Ring digit without atom")
            if ch == "%":
                if i + 2 >= n or not s[i + 1 : i + 3].isdigit():
                    return ParsedMolecule(smiles=s, valid=False, error="Invalid % ring token")
                ring_id = s[i + 1 : i + 3]
                i += 3
            else:
                ring_id = ch
                i += 1
            if ring_id in ring_closures:
                open_atom, open_bond = ring_closures.pop(ring_id)
                order = pending_bond if pending_bond is not None else open_bond
                if order is None:
                    order = (
                        1.5
                        if atoms[open_atom].aromatic and atoms[prev_atom].aromatic
                        else 1.0
                    )
                if not add_bond(open_atom, prev_atom, order):
                    return ParsedMolecule(smiles=s, valid=False, error="Invalid ring closure")
                atoms[open_atom].in_ring = True
                atoms[prev_atom].in_ring = True
                pending_bond = None
            else:
                ring_closures[ring_id] = (prev_atom, pending_bond)
                pending_bond = None
        elif ch == "[":
            end = s.find("]", i)
            if end == -1:
                return ParsedMolecule(smiles=s, valid=False, error="Unclosed '['")
            token = s[i : end + 1]
            m = _BRACKET_RE.match(token)
            if not m:
                return ParsedMolecule(smiles=s, valid=False, error=f"Unsupported atom {token}")
            raw_el = m.group(1)
            aromatic = raw_el.islower()
            el = raw_el.upper() if len(raw_el) == 1 else raw_el
            charge = 0
            if "+" in token:
                charge = 1
            elif "-" in token:
                charge = -1
            idx = len(atoms)
            atoms.append(AtomNode(idx=idx, element=el, aromatic=aromatic, charge=charge))
            adjacency[idx] = []
            if prev_atom is not None:
                order = pending_bond
                if order is None:
                    order = 1.5 if (aromatic and atoms[prev_atom].aromatic) else 1.0
                add_bond(prev_atom, idx, order)
            prev_atom = idx
            pending_bond = None
            i = end + 1
        else:
            # Organic subset atoms: Cl, Br, B, C, N, O, P, S, F, I, c, n, o, s, p
            if s[i : i + 2] in ("Cl", "Br"):
                el = s[i : i + 2]
                aromatic = False
                step = 2
            elif ch in ("B", "C", "N", "O", "P", "S", "F", "I"):
                el = ch
                aromatic = False
                step = 1
            elif ch in ("c", "n", "o", "s", "p"):
                el = ch.upper()
                aromatic = True
                step = 1
            else:
                return ParsedMolecule(smiles=s, valid=False, error=f"Unexpected char '{ch}'")

            idx = len(atoms)
            atoms.append(AtomNode(idx=idx, element=el, aromatic=aromatic))
            adjacency[idx] = []
            if prev_atom is not None:
                order = pending_bond
                if order is None:
                    order = 1.5 if (aromatic and atoms[prev_atom].aromatic) else 1.0
                add_bond(prev_atom, idx, order)
            prev_atom = idx
            pending_bond = None
            i += step

    if stack:
        return ParsedMolecule(smiles=s, valid=False, error="Unclosed '(' branch")
    if ring_closures:
        return ParsedMolecule(smiles=s, valid=False, error="Unclosed ring digit")
    if not atoms:
        return ParsedMolecule(smiles=s, valid=False, error="No atoms parsed")

    # Compute degrees, bond order sums, and check valence
    for atom in atoms:
        nbrs = adjacency.get(atom.idx, [])
        atom.degree = len(nbrs)
        atom.bond_order_sum = sum(order for _, order in nbrs)
        max_v = MAX_VALENCE.get(atom.element, 4)
        effective_max = max_v + (1 if atom.charge > 0 else 0)
        if atom.bond_order_sum > effective_max + 0.5:
            return ParsedMolecule(
                smiles=s,
                valid=False,
                error=f"Valence exceeded on {atom.element}{atom.idx}",
            )

    # Mark atoms belonging to cycles via DFS
    _mark_ring_atoms(atoms, adjacency)

    return ParsedMolecule(
        smiles=s, atoms=atoms, bonds=bonds, adjacency=adjacency, valid=True
    )


def _mark_ring_atoms(
    atoms: List[AtomNode], adjacency: Dict[int, List[Tuple[int, float]]]
) -> None:
    """Approximate ring membership using bridge detection / cycle membership."""
    n = len(atoms)
    if n < 3:
        return
    # Remove degree-1 leaves iteratively; remaining nodes with degree >= 2 are in rings or bridges
    deg = {a.idx: len(adjacency.get(a.idx, [])) for a in atoms}
    queue = [idx for idx, d in deg.items() if d <= 1]
    removed: Set[int] = set()
    while queue:
        u = queue.pop()
        if u in removed:
            continue
        removed.add(u)
        for v, _ in adjacency.get(u, []):
            if v not in removed:
                deg[v] -= 1
                if deg[v] <= 1:
                    queue.append(v)
    for a in atoms:
        if a.idx not in removed and deg[a.idx] >= 2:
            a.in_ring = True


def is_valid_smiles(smiles: str) -> bool:
    if HAS_RDKIT:
        mol = Chem.MolFromSmiles(smiles)
        return mol is not None
    return parse_smiles_graph(smiles).valid


def canonicalize_smiles(smiles: str) -> Optional[str]:
    if HAS_RDKIT:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            return None
        return Chem.MolToSmiles(mol, canonical=True)
    parsed = parse_smiles_graph(smiles)
    if not parsed.valid:
        return None
    return parsed.smiles


def compute_morgan_fingerprint(smiles: str, n_bits: int = 1024) -> Set[int]:
    """Return active bit indices of a radius-2 circular fingerprint."""
    if HAS_RDKIT:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            return set()
        fp = AllChem.GetMorganFingerprintAsBitVect(mol, radius=2, nBits=n_bits)
        return set(fp.GetOnBits())

    parsed = parse_smiles_graph(smiles)
    if not parsed.valid:
        return set()

    bits: Set[int] = set()
    # Radius 0, 1, 2 atom-environment hashing
    atom_invariants: Dict[int, str] = {}
    for a in parsed.atoms:
        inv = f"{a.element}:{'A' if a.aromatic else 'a'}:{a.degree}:{int(a.in_ring)}"
        atom_invariants[a.idx] = inv
        h = int(hashlib.md5(inv.encode()).hexdigest(), 16) % n_bits
        bits.add(h)

    # Radius 1
    r1_labels: Dict[int, str] = {}
    for a in parsed.atoms:
        nbr_tokens = sorted(
            f"{order:.1f}-{atom_invariants[v]}" for v, order in parsed.adjacency[a.idx]
        )
        r1 = f"R1:{atom_invariants[a.idx]}|{'/'.join(nbr_tokens)}"
        r1_labels[a.idx] = r1
        bits.add(int(hashlib.md5(r1.encode()).hexdigest(), 16) % n_bits)

    # Radius 2
    for a in parsed.atoms:
        nbr_r1 = sorted(
            f"{order:.1f}-{r1_labels[v]}" for v, order in parsed.adjacency[a.idx]
        )
        r2 = f"R2:{r1_labels[a.idx]}|{'/'.join(nbr_r1)}"
        bits.add(int(hashlib.md5(r2.encode()).hexdigest(), 16) % n_bits)

    return bits


def tanimoto_similarity(smiles_a: str, smiles_b: str) -> float:
    if HAS_RDKIT:
        ma = Chem.MolFromSmiles(smiles_a)
        mb = Chem.MolFromSmiles(smiles_b)
        if ma is None or mb is None:
            return 0.0
        fa = AllChem.GetMorganFingerprintAsBitVect(ma, 2, nBits=1024)
        fb = AllChem.GetMorganFingerprintAsBitVect(mb, 2, nBits=1024)
        return float(DataStructs.TanimotoSimilarity(fa, fb))

    fp_a = compute_morgan_fingerprint(smiles_a)
    fp_b = compute_morgan_fingerprint(smiles_b)
    if not fp_a or not fp_b:
        return 0.0
    inter = len(fp_a & fp_b)
    union = len(fp_a | fp_b)
    return inter / union if union > 0 else 0.0


def compute_descriptors(smiles: str) -> Dict[str, object]:
    """Compute physicochemical & topological descriptors."""
    if HAS_RDKIT:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            return {"valid": False}
        formula = rdMolDescriptors.CalcMolFormula(mol)
        mw = float(Descriptors.MolWt(mol))
        clogp = float(Descriptors.MolLogP(mol))
        tpsa = float(rdMolDescriptors.CalcTPSA(mol))
        hbd = int(rdMolDescriptors.CalcNumHBD(mol))
        hba = int(rdMolDescriptors.CalcNumHBA(mol))
        rot_bonds = int(rdMolDescriptors.CalcNumRotatableBonds(mol))
        rings = int(rdMolDescriptors.CalcNumRings(mol))
        arom_rings = int(rdMolDescriptors.CalcNumAromaticRings(mol))
        qed_val = float(QED.qed(mol))
        heavy = int(mol.GetNumHeavyAtoms())
        return {
            "valid": True,
            "formula": formula,
            "mw": round(mw, 2),
            "clogp": round(clogp, 2),
            "tpsa": round(tpsa, 2),
            "hbd": hbd,
            "hba": hba,
            "rotatable_bonds": rot_bonds,
            "ring_count": rings,
            "aromatic_rings": arom_rings,
            "heavy_atoms": heavy,
            "qed": round(qed_val, 3),
        }

    parsed = parse_smiles_graph(smiles)
    if not parsed.valid:
        return {"valid": False}

    counts: Dict[str, int] = {}
    total_h = 0
    mw = 0.0
    clogp = 0.0
    tpsa = 0.0
    hbd = 0
    hba = 0
    rot_bonds = 0
    arom_atoms = 0

    for a in parsed.atoms:
        counts[a.element] = counts.get(a.element, 0) + 1
        # Estimate implicit hydrogens
        std_v = {"C": 4, "N": 3, "O": 2, "S": 2, "P": 3, "B": 3}.get(a.element, 1)
        if a.element == "N" and a.charge > 0:
            std_v = 4
        if a.element == "O" and a.charge < 0:
            std_v = 1
        impl_h = max(0, int(round(std_v - a.bond_order_sum)))
        if a.aromatic and a.element == "C":
            impl_h = max(0, 3 - a.degree)
        if a.aromatic and a.element == "N":
            # Pyrrole-like [nH] vs pyridine-like n
            impl_h = 1 if "[nH]" in smiles and a.degree == 2 else 0

        total_h += impl_h
        mw += ATOMIC_WEIGHTS.get(a.element, 12.0) + impl_h * ATOMIC_WEIGHTS["H"]
        clogp += ATOMIC_LOGP.get((a.element, a.aromatic), 0.05)

        if a.element in ("N", "O"):
            hba += 1
            if impl_h > 0:
                hbd += 1
        tpsa += ATOMIC_TPSA.get((a.element, a.aromatic, min(2, impl_h)), 0.0)
        if a.aromatic:
            arom_atoms += 1

    # Nitro/sulfonyl correction to TPSA
    if "S(=O)(=O)" in smiles:
        tpsa += 34.14
    if "[N+](=O)[O-]" in smiles:
        tpsa += 45.8

    for b in parsed.bonds:
        u_a = parsed.atoms[b.u]
        v_a = parsed.atoms[b.v]
        if (
            b.order == 1.0
            and not (u_a.in_ring and v_a.in_ring)
            and u_a.degree > 1
            and v_a.degree > 1
            and u_a.element not in ("F", "Cl", "Br", "I")
            and v_a.element not in ("F", "Cl", "Br", "I")
        ):
            rot_bonds += 1

    # Connected components & cycle rank (E - V + C)
    visited: Set[int] = set()
    components = 0
    for a in parsed.atoms:
        if a.idx not in visited:
            components += 1
            q = [a.idx]
            while q:
                cur = q.pop()
                if cur in visited:
                    continue
                visited.add(cur)
                for nbr, _ in parsed.adjacency.get(cur, []):
                    if nbr not in visited:
                        q.append(nbr)
    ring_count = max(0, len(parsed.bonds) - len(parsed.atoms) + components)
    arom_rings = max(0, round(arom_atoms / 5.5))

    # Build formula in Hill notation
    formula_parts: List[str] = []
    if "C" in counts:
        formula_parts.append(f"C{counts['C'] if counts['C'] > 1 else ''}")
    if total_h > 0:
        formula_parts.append(f"H{total_h if total_h > 1 else ''}")
    for el in sorted(k for k in counts if k not in ("C", "H")):
        formula_parts.append(f"{el}{counts[el] if counts[el] > 1 else ''}")
    formula = "".join(formula_parts)

    # Approximate QED using Bickerton desirability Gaussian windows
    d_mw = math.exp(-0.5 * ((mw - 360.0) / 110.0) ** 2)
    d_logp = math.exp(-0.5 * ((clogp - 2.6) / 1.6) ** 2)
    d_tpsa = math.exp(-0.5 * ((tpsa - 72.0) / 38.0) ** 2)
    d_hbd = math.exp(-0.5 * ((hbd - 1.5) / 1.8) ** 2)
    d_hba = math.exp(-0.5 * ((hba - 5.0) / 3.0) ** 2)
    d_rot = math.exp(-0.5 * ((rot_bonds - 4.0) / 3.2) ** 2)
    qed_approx = (d_mw * d_logp * d_tpsa * d_hbd * d_hba * d_rot) ** (1.0 / 6.0)

    return {
        "valid": True,
        "formula": formula,
        "mw": round(mw, 2),
        "clogp": round(clogp, 2),
        "tpsa": round(tpsa, 2),
        "hbd": hbd,
        "hba": hba,
        "rotatable_bonds": rot_bonds,
        "ring_count": ring_count,
        "aromatic_rings": arom_rings,
        "heavy_atoms": len(parsed.atoms),
        "qed": round(min(0.98, max(0.05, qed_approx)), 3),
    }


def generate_molblock_v2000(smiles: str, title: str = "Candidate") -> str:
    """Generate a valid V2000 MOL block for SDF export."""
    if HAS_RDKIT:
        mol = Chem.MolFromSmiles(smiles)
        if mol is not None:
            AllChem.Compute2DCoords(mol)
            mol.SetProp("_Name", title)
            return Chem.MolToMolBlock(mol)

    parsed = parse_smiles_graph(smiles)
    if not parsed.valid:
        return f"{title}\n  GenAIChem\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n"

    # Compute deterministic 2D layout using BFS + angular ring placement
    n_atoms = len(parsed.atoms)
    coords: Dict[int, Tuple[float, float]] = {}
    placed: Set[int] = set()
    coords[0] = (0.0, 0.0)
    placed.add(0)
    queue = [(0, 0.0)]
    bond_len = 1.5

    while queue:
        u, incoming_angle = queue.pop(0)
        nbrs = [v for v, _ in parsed.adjacency.get(u, []) if v not in placed]
        if not nbrs:
            continue
        spread = 2.0944  # 120 deg
        start_angle = incoming_angle - spread * (len(nbrs) - 1) / 2.0
        for idx, v in enumerate(nbrs):
            angle = start_angle + idx * spread
            ux, uy = coords[u]
            vx = ux + bond_len * math.cos(angle)
            vy = uy + bond_len * math.sin(angle)
            coords[v] = (vx, vy)
            placed.add(v)
            queue.append((v, angle))

    for i in range(n_atoms):
        if i not in coords:
            coords[i] = (i * 1.5, 0.0)

    lines = [
        title[:80],
        "  GenAIChem2D         2D",
        "",
        f"{n_atoms:3d}{len(parsed.bonds):3d}  0  0  0  0  0  0  0  0999 V2000",
    ]
    for a in parsed.atoms:
        x, y = coords[a.idx]
        chg_code = 0
        if a.charge == 1:
            chg_code = 3
        elif a.charge == -1:
            chg_code = 5
        lines.append(
            f"{x:10.4f}{y:10.4f}    0.0000 {a.element:<3s} 0  {chg_code}  0  0  0  0  0  0  0  0  0  0"
        )
    for b in parsed.bonds:
        btype = 4 if b.order == 1.5 else int(round(b.order))
        lines.append(f"{b.u + 1:3d}{b.v + 1:3d}{btype:3d}  0  0  0  0")
    lines.append("M  END")
    return "\n".join(lines) + "\n"
