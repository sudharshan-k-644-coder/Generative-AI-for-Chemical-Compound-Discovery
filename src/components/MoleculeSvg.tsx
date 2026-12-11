import React, { useMemo } from 'react';

export interface MolAtom {
  idx: number;
  element: string;
  aromatic: boolean;
  charge: number;
  x: number;
  y: number;
}

export interface MolBond {
  u: number;
  v: number;
  order: number;
}

export interface MolGraph {
  atoms: MolAtom[];
  bonds: MolBond[];
  rings: number[][];
}

export const ELEMENT_COLOR: Record<string, string> = {
  N: '#2563EB',
  O: '#DC2626',
  S: '#D97706',
  F: '#059669',
  Cl: '#059669',
  Br: '#9A3412',
  I: '#7C3AED',
  P: '#EA580C',
};

export function parseAndLayoutSmiles(smiles: string): MolGraph {
  const atoms: MolAtom[] = [];
  const bonds: MolBond[] = [];
  const adj = new Map<number, Array<{ to: number; order: number }>>();
  const stack: Array<number | null> = [];
  const ringClosures = new Map<string, { atom: number; order: number | null }>();

  let prevAtom: number | null = null;
  let pendingOrder: number | null = null;
  let i = 0;
  const s = (smiles || '').trim();

  const addBond = (u: number, v: number, order: number) => {
    if (u === v) return;
    const nbrs = adj.get(u) || [];
    if (nbrs.some((n) => n.to === v)) return;
    bonds.push({ u, v, order });
    nbrs.push({ to: v, order });
    adj.set(u, nbrs);
    const vNbrs = adj.get(v) || [];
    vNbrs.push({ to: u, order });
    adj.set(v, vNbrs);
  };

  while (i < s.length) {
    const ch = s[i];
    if (ch === '(') {
      stack.push(prevAtom);
      i++;
    } else if (ch === ')') {
      prevAtom = stack.pop() ?? null;
      pendingOrder = null;
      i++;
    } else if (ch === '-' || ch === '=' || ch === '#' || ch === ':') {
      pendingOrder = ch === '=' ? 2 : ch === '#' ? 3 : ch === ':' ? 1.5 : 1;
      i++;
    } else if (ch === '/' || ch === '\\' || ch === '.') {
      if (ch === '.') prevAtom = null;
      i++;
    } else if ((ch >= '0' && ch <= '9') || ch === '%') {
      let ringId = ch;
      if (ch === '%') {
        ringId = s.slice(i + 1, i + 3);
        i += 3;
      } else {
        i++;
      }
      if (prevAtom !== null) {
        const existing = ringClosures.get(ringId);
        if (existing) {
          ringClosures.delete(ringId);
          const order =
            pendingOrder ??
            existing.order ??
            (atoms[existing.atom].aromatic && atoms[prevAtom].aromatic ? 1.5 : 1);
          addBond(existing.atom, prevAtom, order);
          pendingOrder = null;
        } else {
          ringClosures.set(ringId, { atom: prevAtom, order: pendingOrder });
          pendingOrder = null;
        }
      }
    } else if (ch === '[') {
      const end = s.indexOf(']', i);
      if (end === -1) break;
      const inner = s.slice(i + 1, end);
      const m = inner.match(/^(\d*)?(Br|Cl|B|C|N|O|P|S|F|I|c|n|o|s|p)/);
      const raw = m ? m[2] : 'C';
      const aromatic = raw === raw.toLowerCase();
      const element = raw.length === 1 ? raw.toUpperCase() : raw;
      const charge = inner.includes('+') ? 1 : inner.includes('-') ? -1 : 0;
      const idx = atoms.length;
      atoms.push({ idx, element, aromatic, charge, x: 0, y: 0 });
      adj.set(idx, []);
      if (prevAtom !== null) {
        const order =
          pendingOrder ?? (aromatic && atoms[prevAtom].aromatic ? 1.5 : 1);
        addBond(prevAtom, idx, order);
      }
      prevAtom = idx;
      pendingOrder = null;
      i = end + 1;
    } else {
      let element = '';
      let aromatic = false;
      if (s.slice(i, i + 2) === 'Cl' || s.slice(i, i + 2) === 'Br') {
        element = s.slice(i, i + 2);
        i += 2;
      } else if ('BCNOPSFI'.includes(ch)) {
        element = ch;
        i++;
      } else if ('cnosp'.includes(ch)) {
        element = ch.toUpperCase();
        aromatic = true;
        i++;
      } else {
        i++;
        continue;
      }
      const idx = atoms.length;
      atoms.push({ idx, element, aromatic, charge: 0, x: 0, y: 0 });
      adj.set(idx, []);
      if (prevAtom !== null) {
        const order =
          pendingOrder ?? (aromatic && atoms[prevAtom].aromatic ? 1.5 : 1);
        addBond(prevAtom, idx, order);
      }
      prevAtom = idx;
      pendingOrder = null;
    }
  }

  if (atoms.length === 0) {
    return { atoms: [], bonds: [], rings: [] };
  }

  // Detect small cycles (3 to 7 membered rings) via BFS shortest path on bond removal
  const ringSet = new Map<string, number[]>();
  for (const b of bonds) {
    const parent = new Map<number, number>();
    const queue: number[] = [b.u];
    parent.set(b.u, -1);
    let found = false;
    while (queue.length > 0 && !found) {
      const cur = queue.shift()!;
      for (const nbr of adj.get(cur) || []) {
        if ((cur === b.u && nbr.to === b.v) || (cur === b.v && nbr.to === b.u)) continue;
        if (!parent.has(nbr.to)) {
          parent.set(nbr.to, cur);
          if (nbr.to === b.v) {
            found = true;
            break;
          }
          queue.push(nbr.to);
        }
      }
    }
    if (parent.has(b.v)) {
      const path: number[] = [];
      let cur: number | undefined = b.v;
      while (cur !== undefined && cur !== -1) {
        path.push(cur);
        cur = parent.get(cur);
      }
      if (path.length >= 3 && path.length <= 7) {
        const key = [...path].sort((a, c) => a - c).join('-');
        if (!ringSet.has(key)) ringSet.set(key, path);
      }
    }
  }
  const rings = Array.from(ringSet.values());

  // Geometric layout: place rings first as clean regular polygons, then BFS substituents + light force relaxation
  const placed = new Set<number>();
  const bondLen = 30;

  if (rings.length > 0) {
    // Place first ring centered at origin
    const r0 = rings[0];
    const rad0 = bondLen / (2 * Math.sin(Math.PI / r0.length));
    r0.forEach((aIdx, k) => {
      const ang = (2 * Math.PI * k) / r0.length - Math.PI / 2;
      atoms[aIdx].x = rad0 * Math.cos(ang);
      atoms[aIdx].y = rad0 * Math.sin(ang);
      placed.add(aIdx);
    });

    // Place subsequent rings sharing atoms/edges or connected via BFS
    let progress = true;
    while (progress) {
      progress = false;
      for (const ring of rings) {
        const unplacedInRing = ring.filter((a) => !placed.has(a));
        if (unplacedInRing.length === 0 || unplacedInRing.length === ring.length) continue;

        const placedInRing = ring.filter((a) => placed.has(a));
        if (placedInRing.length >= 2) {
          // Shared edge (fused ring)
          const a = placedInRing[0];
          const b = placedInRing[placedInRing.length - 1];
          const mx = (atoms[a].x + atoms[b].x) / 2;
          const my = (atoms[a].y + atoms[b].y) / 2;
          const dx = atoms[b].x - atoms[a].x;
          const dy = atoms[b].y - atoms[a].y;
          const len = Math.hypot(dx, dy) || bondLen;
          // Perpendicular normal pointing away from centroid of placed atoms
          let cx = 0;
          let cy = 0;
          for (const p of placed) {
            cx += atoms[p].x;
            cy += atoms[p].y;
          }
          cx /= placed.size;
          cy /= placed.size;
          let nx = -dy / len;
          let ny = dx / len;
          if ((mx + nx - cx) ** 2 + (my + ny - cy) ** 2 < (mx - nx - cx) ** 2 + (my - ny - cy) ** 2) {
            nx = -nx;
            ny = -ny;
          }
          const polyRad = bondLen / (2 * Math.sin(Math.PI / ring.length));
          const apothem = Math.sqrt(Math.max(1, polyRad * polyRad - (len / 2) ** 2));
          const centerX = mx + nx * apothem;
          const centerY = my + ny * apothem;

          const idxA = ring.indexOf(a);
          const idxB = ring.indexOf(b);
          const baseAngle = Math.atan2(atoms[a].y - centerY, atoms[a].x - centerX);
          const bAngle = Math.atan2(atoms[b].y - centerY, atoms[b].x - centerX);
          const step = (2 * Math.PI) / ring.length;
          // Determine winding direction
          const diffPlus = Math.atan2(Math.sin(baseAngle + step - bAngle), Math.cos(baseAngle + step - bAngle));
          const diffMinus = Math.atan2(Math.sin(baseAngle - step - bAngle), Math.cos(baseAngle - step - bAngle));
          const dir =
            ((idxB - idxA + ring.length) % ring.length === 1 && Math.abs(diffPlus) < Math.abs(diffMinus)) ||
            ((idxA - idxB + ring.length) % ring.length === 1 && Math.abs(diffMinus) < Math.abs(diffPlus))
              ? 1
              : -1;

          ring.forEach((atomId, pos) => {
            if (!placed.has(atomId)) {
              const offset = ((pos - idxA + ring.length) % ring.length) * dir * step;
              atoms[atomId].x = centerX + polyRad * Math.cos(baseAngle + offset);
              atoms[atomId].y = centerY + polyRad * Math.sin(baseAngle + offset);
              placed.add(atomId);
            }
          });
          progress = true;
        }
      }
    }
  }

  if (!placed.has(0)) {
    atoms[0].x = 0;
    atoms[0].y = 0;
    placed.add(0);
  }

  // Place remaining substituents and spiro/linked rings by BFS
  const bfsQueue: number[] = Array.from(placed);
  while (bfsQueue.length > 0) {
    const u = bfsQueue.shift()!;
    const nbrs = (adj.get(u) || []).map((n) => n.to).filter((v) => !placed.has(v));
    if (nbrs.length === 0) continue;

    // Average angle away from already-placed neighbors
    const placedNbrs = (adj.get(u) || []).map((n) => n.to).filter((v) => placed.has(v));
    let outAngle = 0;
    if (placedNbrs.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const p of placedNbrs) {
        sx += atoms[u].x - atoms[p].x;
        sy += atoms[u].y - atoms[p].y;
      }
      outAngle = Math.atan2(sy, sx);
    }

    const spread = nbrs.length === 1 ? 0 : Math.PI / 3;
    nbrs.forEach((v, idx) => {
      const ang = outAngle + (idx - (nbrs.length - 1) / 2) * spread;
      // Check if v belongs to an unplaced ring
      const unplacedRing = rings.find((r) => r.includes(v) && r.every((a) => !placed.has(a)));
      if (unplacedRing) {
        const polyRad = bondLen / (2 * Math.sin(Math.PI / unplacedRing.length));
        const cx = atoms[u].x + (bondLen + polyRad) * Math.cos(ang);
        const cy = atoms[u].y + (bondLen + polyRad) * Math.sin(ang);
        const vPos = unplacedRing.indexOf(v);
        const startAng = Math.atan2(atoms[u].y - cy, atoms[u].x - cx);
        unplacedRing.forEach((aId, pos) => {
          const offset = ((pos - vPos + unplacedRing.length) % unplacedRing.length) * ((2 * Math.PI) / unplacedRing.length);
          atoms[aId].x = cx + polyRad * Math.cos(startAng + offset);
          atoms[aId].y = cy + polyRad * Math.sin(startAng + offset);
          placed.add(aId);
          bfsQueue.push(aId);
        });
      } else {
        atoms[v].x = atoms[u].x + bondLen * Math.cos(ang);
        atoms[v].y = atoms[u].y + bondLen * Math.sin(ang);
        placed.add(v);
        bfsQueue.push(v);
      }
    });
  }

  // Light spring-repulsion relaxation to avoid non-bonded atom overlaps
  for (let iter = 0; iter < 35; iter++) {
    for (let a = 0; a < atoms.length; a++) {
      for (let b = a + 1; b < atoms.length; b++) {
        const dx = atoms[b].x - atoms[a].x;
        const dy = atoms[b].y - atoms[a].y;
        const d = Math.hypot(dx, dy) || 0.1;
        const connected = (adj.get(a) || []).some((n) => n.to === b);
        if (connected) {
          const f = (d - bondLen) * 0.08;
          atoms[a].x += (dx / d) * f;
          atoms[a].y += (dy / d) * f;
          atoms[b].x -= (dx / d) * f;
          atoms[b].y -= (dy / d) * f;
        } else if (d < bondLen * 0.92) {
          const rep = (bondLen * 0.92 - d) * 0.15;
          atoms[a].x -= (dx / d) * rep;
          atoms[a].y -= (dy / d) * rep;
          atoms[b].x += (dx / d) * rep;
          atoms[b].y += (dy / d) * rep;
        }
      }
    }
  }

  return { atoms, bonds, rings };
}

interface MoleculeSvgProps {
  smiles: string;
  width?: number;
  height?: number;
  className?: string;
}

export const MoleculeSvg: React.FC<MoleculeSvgProps> = ({
  smiles,
  width = 320,
  height = 200,
  className = '',
}) => {
  const graph = useMemo(() => parseAndLayoutSmiles(smiles), [smiles]);

  if (graph.atoms.length === 0) {
    return (
      <div
        className={`flex items-center justify-center hf-surface-2 border hf-border rounded text-xs font-mono hf-text-muted ${className}`}
        style={{ width, height }}
      >
        Invalid SMILES
      </div>
    );
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const a of graph.atoms) {
    minX = Math.min(minX, a.x);
    maxX = Math.max(maxX, a.x);
    minY = Math.min(minY, a.y);
    maxY = Math.max(maxY, a.y);
  }

  const pad = 26;
  const spanX = Math.max(40, maxX - minX);
  const spanY = Math.max(40, maxY - minY);
  const viewBox = `${minX - pad} ${minY - pad} ${spanX + pad * 2} ${spanY + pad * 2}`;

  return (
    <svg
      viewBox={viewBox}
      width={width}
      height={height}
      className={className}
      role="img"
      aria-label={`2D chemical structure for ${smiles}`}
    >
      {/* Aromatic ring circles */}
      {graph.rings.map((ring, rIdx) => {
        const isArom = ring.filter((id) => graph.atoms[id]?.aromatic).length >= ring.length - 1;
        if (!isArom) return null;
        const cx = ring.reduce((acc, id) => acc + graph.atoms[id].x, 0) / ring.length;
        const cy = ring.reduce((acc, id) => acc + graph.atoms[id].y, 0) / ring.length;
        const avgR =
          ring.reduce((acc, id) => acc + Math.hypot(graph.atoms[id].x - cx, graph.atoms[id].y - cy), 0) /
          ring.length;
        return (
          <circle
            key={`ring-${rIdx}`}
            cx={cx}
            cy={cy}
            r={avgR * 0.58}
            fill="none"
            stroke="var(--mol-ring, #94A3B8)"
            strokeWidth={1.3}
            strokeDasharray="3 2"
          />
        );
      })}

      {/* Bonds */}
      {graph.bonds.map((b, idx) => {
        const a1 = graph.atoms[b.u];
        const a2 = graph.atoms[b.v];
        const dx = a2.x - a1.x;
        const dy = a2.y - a1.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * 2.4;
        const ny = (dx / len) * 2.4;

        if (b.order === 2) {
          return (
            <g key={`bond-${idx}`}>
              <line x1={a1.x + nx} y1={a1.y + ny} x2={a2.x + nx} y2={a2.y + ny} stroke="var(--mol-bond, #334155)" strokeWidth={1.6} strokeLinecap="round" />
              <line x1={a1.x - nx} y1={a1.y - ny} x2={a2.x - nx} y2={a2.y - ny} stroke="var(--mol-bond, #334155)" strokeWidth={1.6} strokeLinecap="round" />
            </g>
          );
        }
        if (b.order === 3) {
          return (
            <g key={`bond-${idx}`}>
              <line x1={a1.x} y1={a1.y} x2={a2.x} y2={a2.y} stroke="var(--mol-bond, #334155)" strokeWidth={1.5} strokeLinecap="round" />
              <line x1={a1.x + nx * 1.4} y1={a1.y + ny * 1.4} x2={a2.x + nx * 1.4} y2={a2.y + ny * 1.4} stroke="var(--mol-bond, #334155)" strokeWidth={1.3} strokeLinecap="round" />
              <line x1={a1.x - nx * 1.4} y1={a1.y - ny * 1.4} x2={a2.x - nx * 1.4} y2={a2.y - ny * 1.4} stroke="var(--mol-bond, #334155)" strokeWidth={1.3} strokeLinecap="round" />
            </g>
          );
        }
        return (
          <line
            key={`bond-${idx}`}
            x1={a1.x}
            y1={a1.y}
            x2={a2.x}
            y2={a2.y}
            stroke="var(--mol-bond, #334155)"
            strokeWidth={1.7}
            strokeLinecap="round"
          />
        );
      })}

      {/* Heteroatom labels */}
      {graph.atoms.map((a) => {
        if (a.element === 'C') return null;
        const color = ELEMENT_COLOR[a.element] || 'var(--chart-text-strong, #0F172A)';
        return (
          <g key={`atom-${a.idx}`}>
            <circle cx={a.x} cy={a.y} r={8.2} fill="var(--mol-bg, #FFFFFF)" />
            <text
              x={a.x}
              y={a.y + 3.5}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={600}
              fontFamily="IBM Plex Mono, monospace"
              fill={color}
            >
              {a.element}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
