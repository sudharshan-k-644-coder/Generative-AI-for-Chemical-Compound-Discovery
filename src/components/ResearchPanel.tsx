import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FlaskConical,
  Loader2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import {
  CandidateMolecule,
  DeepResearchHistoryEntry,
  DiscoveryRunResponse,
  DockedPose,
  RetroRoute,
} from '../types/discovery';
import { MoleculeSvg } from './MoleculeSvg';
import { PillNavTheme } from './PillNav';
import { exportFourPillarPdf } from '../utils/fourPillarPdfExporter';

type SearchMode = 'fast' | 'deep';
type PillarTab = 'all' | 'binding' | 'synthesis' | 'admet' | 'patent';

interface ResearchPanelProps {
  targetName: string;
  targetChemblId: string;
  targetPdbId: string;
  selectedCandidate: CandidateMolecule | null;
  discoveryResult?: DiscoveryRunResponse | null;
  isRunningDiscovery?: boolean;
  weights?: {
    binding: number;
    sa: number;
    admet: number;
    patent: number;
  };
  onRunDiscovery?: () => void;
  // Kept optional for compatibility with existing App.tsx props
  restoredEntry?: DeepResearchHistoryEntry | null;
  initialQuery?: string;
  initialMode?: SearchMode;
  onDraftChange?: (query: string, mode: SearchMode) => void;
  themeMode?: PillNavTheme;
  onSaveHistory?: (entry: DeepResearchHistoryEntry) => void;
}

const PALETTE = {
  navy: '#1E3A5F',
  navyDark: '#60A5FA',
  teal: '#0F766E',
  tealDark: '#2DD4BF',
  amber: '#B45309',
  amberDark: '#FBBF24',
  crimson: '#991B1B',
  crimsonDark: '#F87171',
  slate: '#475569',
  slateDark: '#94A3B8',
  mutedDot: '#94A3B8',
};

function getChartColors(themeMode: PillNavTheme) {
  const isDark = themeMode === 'dark';
  return {
    binding: isDark ? PALETTE.navyDark : PALETTE.navy,
    synthesis: isDark ? PALETTE.tealDark : PALETTE.teal,
    admet: isDark ? PALETTE.slateDark : PALETTE.slate,
    patent: isDark ? PALETTE.amberDark : PALETTE.amber,
    alert: isDark ? PALETTE.crimsonDark : PALETTE.crimson,
    good: isDark ? PALETTE.tealDark : PALETTE.teal,
    warn: isDark ? PALETTE.amberDark : PALETTE.amber,
    neutral: isDark ? '#475569' : '#CBD5E1',
  };
}

interface HoverTip {
  x: number;
  y: number;
  title: string;
  detail: string;
}

const ChartTooltip: React.FC<{ tip: HoverTip | null }> = ({ tip }) => {
  if (!tip) return null;
  const clampedX = Math.min(Math.max(tip.x, 75), 325);
  const clampedY = Math.max(tip.y - 12, 22);
  return (
    <g pointerEvents="none">
      <rect
        x={clampedX - 72}
        y={clampedY - 20}
        width={144}
        height={32}
        rx={4}
        fill="#0F172A"
        opacity={0.94}
      />
      <text
        x={clampedX}
        y={clampedY - 7}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={10}
        fontWeight={600}
        fontFamily="var(--font-mono)"
      >
        {tip.title}
      </text>
      <text
        x={clampedX}
        y={clampedY + 5}
        textAnchor="middle"
        fill="#CBD5E1"
        fontSize={9}
        fontFamily="var(--font-sans)"
      >
        {tip.detail}
      </text>
    </g>
  );
};

// ---------------- Pillar 1 Diagrams ----------------

const BindingScatterChart: React.FC<{
  candidates: CandidateMolecule[];
  selectedId: string;
  onSelect: (id: string) => void;
  colors: ReturnType<typeof getChartColors>;
}> = ({ candidates, selectedId, onSelect, colors }) => {
  const [tip, setTip] = useState<HoverTip | null>(null);
  const W = 400;
  const H = 228;
  const pad = { l: 44, r: 18, t: 18, b: 36 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  const picVals = candidates.map((c) => c.binding.predicted_pic50);
  const minX = Math.max(4, Math.floor(Math.min(...picVals, 5) * 2) / 2 - 0.25);
  const maxX = Math.ceil(Math.max(...picVals, 8.5) * 2) / 2 + 0.25;
  const sx = (v: number) => pad.l + ((v - minX) / Math.max(0.5, maxX - minX)) * pw;
  const sy = (v: number) => pad.t + ph - Math.max(0, Math.min(1, v)) * ph;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Binding score versus predicted pIC50 scatter plot">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="var(--chart-grid)" strokeWidth={1} />
          <text x={pad.l - 7} y={sy(t) + 3.5} textAnchor="end" fontSize={9.5} fill="var(--chart-text)" fontFamily="var(--font-mono)">
            {t.toFixed(2)}
          </text>
        </g>
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
        const val = minX + (maxX - minX) * frac;
        return (
          <g key={frac}>
            <line x1={sx(val)} x2={sx(val)} y1={pad.t} y2={pad.t + ph} stroke="var(--chart-grid)" strokeWidth={1} />
            <text x={sx(val)} y={H - 18} textAnchor="middle" fontSize={9.5} fill="var(--chart-text)" fontFamily="var(--font-mono)">
              {val.toFixed(1)}
            </text>
          </g>
        );
      })}
      <line x1={pad.l} x2={W - pad.r} y1={pad.t + ph} y2={pad.t + ph} stroke="var(--chart-axis)" strokeWidth={1.2} />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={pad.t + ph} stroke="var(--chart-axis)" strokeWidth={1.2} />
      <text x={pad.l + pw / 2} y={H - 3} textAnchor="middle" fontSize={10} fill="var(--chart-text)">
        Predicted pIC50 (higher = stronger binding)
      </text>
      <text
        x={12}
        y={pad.t + ph / 2}
        textAnchor="middle"
        fontSize={10}
        fill="var(--chart-text)"
        transform={`rotate(-90 12 ${pad.t + ph / 2})`}
      >
        Binding Score
      </text>

      {candidates.map((c) => {
        const cx = sx(c.binding.predicted_pic50);
        const cy = sy(c.binding.binding_score);
        const isSel = c.compound_id === selectedId;
        return (
          <circle
            key={c.compound_id}
            cx={cx}
            cy={cy}
            r={isSel ? 6.5 : c.pareto_optimal ? 4.8 : 3.6}
            fill={isSel ? colors.alert : c.pareto_optimal ? colors.binding : PALETTE.mutedDot}
            fillOpacity={isSel ? 1 : 0.82}
            stroke={isSel ? '#FFFFFF' : 'none'}
            strokeWidth={isSel ? 1.8 : 0}
            className="cursor-pointer"
            onClick={() => onSelect(c.compound_id)}
            onMouseEnter={() =>
              setTip({
                x: cx,
                y: cy,
                title: c.compound_id,
                detail: `pIC50 ${c.binding.predicted_pic50.toFixed(2)} · Kd ${c.binding.predicted_kd_nm.toFixed(1)} nM`,
              })
            }
            onMouseLeave={() => setTip(null)}
          />
        );
      })}
      <ChartTooltip tip={tip} />
    </svg>
  );
};

const EnergyBreakdownChart: React.FC<{
  pose: DockedPose | undefined;
  colors: ReturnType<typeof getChartColors>;
}> = ({ pose, colors }) => {
  if (!pose) {
    return <p className="text-xs hf-text-muted py-10 text-center">No docked pose energy data available for this compound.</p>;
  }
  const rows = [
    { label: 'Hydrogen Bond', val: pose.energy_breakdown.hbond_kcal },
    { label: 'Hydrophobic', val: pose.energy_breakdown.hydrophobic_kcal },
    { label: 'Pi-Stacking', val: pose.energy_breakdown.pi_stacking_kcal },
    { label: 'Torsional Penalty', val: pose.energy_breakdown.torsional_penalty_kcal },
    { label: 'Desolvation', val: pose.energy_breakdown.desolvation_kcal },
  ];
  const maxAbs = Math.max(2, ...rows.map((r) => Math.abs(r.val)));
  const W = 400;
  const H = 228;
  const labelW = 104;
  const rightPad = 52;
  const plotW = W - labelW - rightPad;
  const zeroX = labelW + plotW * 0.56;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Docking interaction energy breakdown bar chart">
      <line x1={zeroX} x2={zeroX} y1={18} y2={H - 28} stroke="var(--chart-axis)" strokeWidth={1.2} />
      {rows.map((row, idx) => {
        const y = 28 + idx * 32;
        const barW = (Math.abs(row.val) / maxAbs) * (plotW * 0.44);
        const favorable = row.val <= 0;
        return (
          <g key={row.label}>
            <text x={labelW - 8} y={y + 12} textAnchor="end" fontSize={10.2} fill="var(--chart-text-strong)">
              {row.label}
            </text>
            <rect
              x={favorable ? zeroX - barW : zeroX}
              y={y + 1}
              width={Math.max(2, barW)}
              height={16}
              rx={2}
              fill={favorable ? colors.good : colors.warn}
              opacity={0.9}
            />
            <text
              x={W - 6}
              y={y + 12.5}
              textAnchor="end"
              fontSize={10}
              fill="var(--chart-text)"
              fontFamily="var(--font-mono)"
            >
              {row.val > 0 ? `+${row.val.toFixed(2)}` : row.val.toFixed(2)}
            </text>
          </g>
        );
      })}
      <text x={zeroX - 10} y={H - 9} textAnchor="end" fontSize={9.5} fill="var(--chart-text)">
        ← Favorable binding
      </text>
      <text x={zeroX + 10} y={H - 9} textAnchor="start" fontSize={9.5} fill="var(--chart-text)">
        Energy penalty →
      </text>
    </svg>
  );
};

const PocketContactSchematic: React.FC<{
  pose: DockedPose | undefined;
  compoundId: string;
  pdbId: string;
  colors: ReturnType<typeof getChartColors>;
}> = ({ pose, compoundId, pdbId, colors }) => {
  const contacts = pose?.pocket_contacts || [];
  if (contacts.length === 0) {
    return <p className="text-xs hf-text-muted py-10 text-center">No active-site contact residues recorded.</p>;
  }
  const W = 440;
  const H = 228;
  const cx = W / 2;
  const cy = H / 2;
  const rx = 148;
  const ry = 76;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Active site pocket contact schematic diagram">
      {/* Subtle dashed binding pocket ring */}
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx - 30}
        ry={ry - 14}
        fill="none"
        stroke="var(--chart-axis)"
        strokeDasharray="4 4"
        strokeWidth={1}
      />

      {contacts.slice(0, 6).map((ct, idx) => {
        const total = Math.min(contacts.length, 6);
        const angle = (Math.PI * 2 * idx) / total - Math.PI / 2;
        const nx = cx + Math.cos(angle) * rx;
        const ny = cy + Math.sin(angle) * ry;
        const mx = (cx + nx) / 2;
        const my = (cy + ny) / 2;
        return (
          <g key={`${ct.residue}-${idx}`}>
            <line
              x1={cx}
              y1={cy}
              x2={nx}
              y2={ny}
              stroke={ct.interaction.toLowerCase().includes('h-bond') ? colors.good : colors.binding}
              strokeWidth={1.5}
              strokeDasharray={ct.interaction.toLowerCase().includes('hydrophobic') ? '3 3' : undefined}
            />
            <rect
              x={mx - 20}
              y={my - 8}
              width={40}
              height={15}
              rx={3}
              fill="var(--mol-bg)"
              stroke="var(--chart-grid)"
            />
            <text
              x={mx}
              y={my + 3}
              textAnchor="middle"
              fontSize={9}
              fill="var(--chart-text)"
              fontFamily="var(--font-mono)"
            >
              {ct.distance_a} Å
            </text>

            <rect
              x={nx - 56}
              y={ny - 18}
              width={112}
              height={36}
              rx={5}
              fill="var(--mol-bg)"
              stroke="var(--chart-axis)"
              strokeWidth={1}
            />
            <text
              x={nx}
              y={ny - 3}
              textAnchor="middle"
              fontSize={10}
              fontWeight={600}
              fill="var(--chart-text-strong)"
              fontFamily="var(--font-mono)"
            >
              {ct.residue}
            </text>
            <text
              x={nx}
              y={ny + 11}
              textAnchor="middle"
              fontSize={8.5}
              fill="var(--chart-text)"
            >
              {ct.interaction.length > 20 ? `${ct.interaction.slice(0, 19)}…` : ct.interaction}
            </text>
          </g>
        );
      })}

      {/* Central ligand node */}
      <rect
        x={cx - 56}
        y={cy - 22}
        width={112}
        height={44}
        rx={6}
        fill={colors.binding}
      />
      <text
        x={cx}
        y={cy - 3}
        textAnchor="middle"
        fontSize={10.5}
        fontWeight={700}
        fill="#FFFFFF"
        fontFamily="var(--font-mono)"
      >
        {compoundId}
      </text>
      <text x={cx} y={cy + 12} textAnchor="middle" fontSize={9} fill="#E2E8F0">
        PDB {pdbId} · {pose ? `${pose.docking_affinity_kcal_mol.toFixed(2)} kcal/mol` : 'Ligand'}
      </text>
    </svg>
  );
};

// ---------------- Pillar 2 Diagrams ----------------

const SaHistogramChart: React.FC<{
  bins: Array<{ bin: string; count: number }>;
  colors: ReturnType<typeof getChartColors>;
}> = ({ bins, colors }) => {
  const W = 400;
  const H = 220;
  const pad = { l: 38, r: 16, t: 22, b: 36 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const slotW = pw / Math.max(1, bins.length);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Synthetic accessibility score distribution chart">
      {[0, 0.5, 1].map((frac) => {
        const y = pad.t + ph - frac * ph;
        return (
          <g key={frac}>
            <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
            <text x={pad.l - 7} y={y + 3.5} textAnchor="end" fontSize={9.5} fill="var(--chart-text)" fontFamily="var(--font-mono)">
              {Math.round(maxCount * frac)}
            </text>
          </g>
        );
      })}
      {bins.map((b, i) => {
        const bh = (b.count / maxCount) * ph;
        const bx = pad.l + i * slotW + slotW * 0.16;
        const bw = Math.max(10, slotW * 0.68);
        const by = pad.t + ph - bh;
        return (
          <g key={b.bin}>
            <rect x={bx} y={by} width={bw} height={Math.max(2, bh)} rx={2} fill={colors.synthesis} opacity={0.88} />
            <text x={bx + bw / 2} y={by - 5} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="var(--chart-text-strong)" fontFamily="var(--font-mono)">
              {b.count}
            </text>
            <text x={bx + bw / 2} y={H - 18} textAnchor="middle" fontSize={9} fill="var(--chart-text)" fontFamily="var(--font-mono)">
              {b.bin}
            </text>
          </g>
        );
      })}
      <line x1={pad.l} x2={W - pad.r} y1={pad.t + ph} y2={pad.t + ph} stroke="var(--chart-axis)" strokeWidth={1.2} />
      <text x={pad.l + pw / 2} y={H - 3} textAnchor="middle" fontSize={10} fill="var(--chart-text)">
        Normalized SA Score Bin (higher = easier to synthesize)
      </text>
    </svg>
  );
};

const RouteYieldChart: React.FC<{
  routes: RetroRoute[];
  selectedId: string;
  onSelect: (id: string) => void;
  colors: ReturnType<typeof getChartColors>;
}> = ({ routes, selectedId, onSelect, colors }) => {
  const valid = routes.filter((r) => !r.blocked_by_safety && typeof r.overall_yield_pct === 'number').slice(0, 7);
  if (valid.length === 0) {
    return <p className="text-xs hf-text-muted py-10 text-center">No planned synthesis routes available.</p>;
  }
  const W = 400;
  const H = 220;
  const labelW = 92;
  const plotW = W - labelW - 56;
  const maxY = Math.max(80, ...valid.map((r) => r.overall_yield_pct || 0));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Estimated overall synthesis yield by candidate">
      {valid.map((rt, idx) => {
        const y = 18 + idx * 27;
        const val = rt.overall_yield_pct || 0;
        const bw = (val / maxY) * plotW;
        const isSel = rt.compound_id === selectedId;
        return (
          <g key={rt.compound_id} className="cursor-pointer" onClick={() => onSelect(rt.compound_id)}>
            <text
              x={labelW - 8}
              y={y + 12}
              textAnchor="end"
              fontSize={9.8}
              fontWeight={isSel ? 700 : 400}
              fill="var(--chart-text-strong)"
              fontFamily="var(--font-mono)"
            >
              {rt.compound_id}
            </text>
            <rect x={labelW} y={y + 2} width={plotW} height={14} rx={2} fill="var(--chart-grid)" />
            <rect
              x={labelW}
              y={y + 2}
              width={Math.max(3, bw)}
              height={14}
              rx={2}
              fill={isSel ? colors.binding : colors.synthesis}
            />
            <text
              x={W - 6}
              y={y + 12.5}
              textAnchor="end"
              fontSize={9.3}
              fill="var(--chart-text)"
              fontFamily="var(--font-mono)"
            >
              {val.toFixed(0)}% ({rt.step_count ?? rt.steps.length} stp)
            </text>
          </g>
        );
      })}
      <text x={labelW + plotW / 2} y={H - 4} textAnchor="middle" fontSize={10} fill="var(--chart-text)">
        Estimated Overall Yield (%) · Click bar to inspect
      </text>
    </svg>
  );
};

// ---------------- Pillar 3 Diagrams ----------------

const AdmetRadarChart: React.FC<{
  candidate: CandidateMolecule;
  colors: ReturnType<typeof getChartColors>;
}> = ({ candidate, colors }) => {
  const axes = [
    { label: 'MW', val: candidate.descriptors.mw, limit: 500, unit: 'Da' },
    { label: 'cLogP', val: Math.max(0, candidate.descriptors.clogp), limit: 5, unit: '' },
    { label: 'TPSA', val: candidate.descriptors.tpsa, limit: 140, unit: 'Å²' },
    { label: 'HBD', val: candidate.descriptors.hbd, limit: 5, unit: '' },
    { label: 'HBA', val: candidate.descriptors.hba, limit: 10, unit: '' },
    { label: 'RotBonds', val: candidate.descriptors.rotatable_bonds, limit: 10, unit: '' },
  ];

  const W = 360;
  const H = 236;
  const cx = W / 2;
  const cy = H / 2 + 4;
  const R = 76;

  const pt = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
    const r = Math.min(1.25, Math.max(0.08, ratio)) * R;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const;
  };

  const limitPoly = axes.map((_, i) => pt(i, 1).join(',')).join(' ');
  const candPoly = axes.map((a, i) => pt(i, a.val / a.limit).join(',')).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Six-axis oral drug-likeness radar chart versus Lipinski and Veber limits">
      {[0.33, 0.66, 1.0].map((level) => (
        <polygon
          key={level}
          points={axes.map((_, i) => pt(i, level).join(',')).join(' ')}
          fill="none"
          stroke={level === 1 ? colors.good : 'var(--chart-grid)'}
          strokeWidth={level === 1 ? 1.4 : 1}
          strokeDasharray={level === 1 ? '4 3' : undefined}
        />
      ))}
      {axes.map((a, i) => {
        const [ex, ey] = pt(i, 1.15);
        const [lx, ly] = pt(i, 1.32);
        return (
          <g key={a.label}>
            <line x1={cx} y1={cy} x2={ex} y2={ey} stroke="var(--chart-grid)" strokeWidth={1} />
            <text
              x={lx}
              y={ly - 2}
              textAnchor="middle"
              fontSize={9.6}
              fontWeight={600}
              fill="var(--chart-text-strong)"
            >
              {a.label}
            </text>
            <text
              x={lx}
              y={ly + 9}
              textAnchor="middle"
              fontSize={8.5}
              fill="var(--chart-text)"
              fontFamily="var(--font-mono)"
            >
              {a.val.toFixed(a.label === 'MW' || a.label === 'TPSA' ? 0 : 1)}/{a.limit}
            </text>
          </g>
        );
      })}
      <polygon points={limitPoly} fill="none" stroke="transparent" />
      <polygon
        points={candPoly}
        fill={colors.binding}
        fillOpacity={0.22}
        stroke={colors.binding}
        strokeWidth={2}
      />
      {axes.map((a, i) => {
        const [dx, dy] = pt(i, a.val / a.limit);
        const over = a.val > a.limit;
        return (
          <circle
            key={a.label}
            cx={dx}
            cy={dy}
            r={3.5}
            fill={over ? colors.alert : colors.binding}
          />
        );
      })}
    </svg>
  );
};

const MwClogpScatterChart: React.FC<{
  candidates: CandidateMolecule[];
  selectedId: string;
  onSelect: (id: string) => void;
  colors: ReturnType<typeof getChartColors>;
}> = ({ candidates, selectedId, onSelect, colors }) => {
  const [tip, setTip] = useState<HoverTip | null>(null);
  const W = 400;
  const H = 236;
  const pad = { l: 42, r: 18, t: 18, b: 36 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  const mwMin = 200;
  const mwMax = 620;
  const lpMin = 0;
  const lpMax = 6.5;
  const sx = (v: number) => pad.l + Math.max(0, Math.min(1, (v - mwMin) / (mwMax - mwMin))) * pw;
  const sy = (v: number) => pad.t + ph - Math.max(0, Math.min(1, (v - lpMin) / (lpMax - lpMin))) * ph;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Molecular weight versus cLogP Lipinski window scatter plot">
      {/* Shaded Lipinski compliant window */}
      <rect
        x={sx(mwMin)}
        y={sy(5)}
        width={sx(500) - sx(mwMin)}
        height={sy(0) - sy(5)}
        fill={colors.good}
        fillOpacity={0.08}
      />
      <line x1={sx(500)} x2={sx(500)} y1={sy(5)} y2={sy(0)} stroke={colors.good} strokeDasharray="4 3" strokeWidth={1.3} />
      <line x1={sx(mwMin)} x2={sx(500)} y1={sy(5)} y2={sy(5)} stroke={colors.good} strokeDasharray="4 3" strokeWidth={1.3} />
      <text x={sx(212)} y={sy(4.65)} fontSize={9} fontWeight={600} fill={colors.good}>
        Lipinski Ro5 Window (MW ≤ 500, cLogP ≤ 5)
      </text>

      {[200, 300, 400, 500, 600].map((tick) => (
        <text key={tick} x={sx(tick)} y={H - 18} textAnchor="middle" fontSize={9.5} fill="var(--chart-text)" fontFamily="var(--font-mono)">
          {tick}
        </text>
      ))}
      {[0, 2, 4, 5, 6].map((tick) => (
        <text key={tick} x={pad.l - 7} y={sy(tick) + 3.5} textAnchor="end" fontSize={9.5} fill="var(--chart-text)" fontFamily="var(--font-mono)">
          {tick}
        </text>
      ))}

      <line x1={pad.l} x2={W - pad.r} y1={pad.t + ph} y2={pad.t + ph} stroke="var(--chart-axis)" strokeWidth={1.2} />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={pad.t + ph} stroke="var(--chart-axis)" strokeWidth={1.2} />
      <text x={pad.l + pw / 2} y={H - 3} textAnchor="middle" fontSize={10} fill="var(--chart-text)">
        Molecular Weight (Da)
      </text>
      <text
        x={12}
        y={pad.t + ph / 2}
        textAnchor="middle"
        fontSize={10}
        fill="var(--chart-text)"
        transform={`rotate(-90 12 ${pad.t + ph / 2})`}
      >
        cLogP (Lipophilicity)
      </text>

      {candidates.map((c) => {
        const cx = sx(c.descriptors.mw);
        const cy = sy(c.descriptors.clogp);
        const isSel = c.compound_id === selectedId;
        return (
          <circle
            key={c.compound_id}
            cx={cx}
            cy={cy}
            r={isSel ? 6.5 : 4}
            fill={isSel ? colors.alert : c.admet.lipinski_pass ? colors.good : colors.warn}
            fillOpacity={isSel ? 1 : 0.82}
            stroke={isSel ? '#FFFFFF' : 'none'}
            strokeWidth={isSel ? 1.8 : 0}
            className="cursor-pointer"
            onClick={() => onSelect(c.compound_id)}
            onMouseEnter={() =>
              setTip({
                x: cx,
                y: cy,
                title: c.compound_id,
                detail: `MW ${c.descriptors.mw.toFixed(1)} · cLogP ${c.descriptors.clogp.toFixed(2)}`,
              })
            }
            onMouseLeave={() => setTip(null)}
          />
        );
      })}
      <ChartTooltip tip={tip} />
    </svg>
  );
};

// ---------------- Pillar 4 Diagrams ----------------

const PatentQuadrantChart: React.FC<{
  candidates: CandidateMolecule[];
  selectedId: string;
  onSelect: (id: string) => void;
  colors: ReturnType<typeof getChartColors>;
}> = ({ candidates, selectedId, onSelect, colors }) => {
  const [tip, setTip] = useState<HoverTip | null>(null);
  const W = 400;
  const H = 232;
  const pad = { l: 44, r: 18, t: 18, b: 36 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const sx = (v: number) => pad.l + Math.max(0, Math.min(1, v)) * pw;
  const sy = (v: number) => pad.t + ph - Math.max(0, Math.min(1, v)) * ph;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Patent similarity versus binding score quadrant plot">
      <rect x={pad.l} y={pad.t} width={sx(0.55) - pad.l} height={ph} fill={colors.good} fillOpacity={0.07} />
      <line x1={sx(0.55)} x2={sx(0.55)} y1={pad.t} y2={pad.t + ph} stroke={colors.warn} strokeDasharray="4 3" strokeWidth={1.3} />
      <text x={pad.l + 8} y={pad.t + 14} fontSize={9.2} fontWeight={600} fill={colors.good}>
        Novel Scaffold Zone (&lt; 0.55)
      </text>
      <text x={sx(0.55) + 7} y={pad.t + 14} fontSize={9.2} fontWeight={600} fill={colors.alert}>
        Higher Overlap Risk
      </text>

      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="var(--chart-grid)" strokeWidth={1} />
          <text x={pad.l - 7} y={sy(t) + 3.5} textAnchor="end" fontSize={9.5} fill="var(--chart-text)" fontFamily="var(--font-mono)">
            {t.toFixed(2)}
          </text>
        </g>
      ))}
      {[0, 0.25, 0.55, 0.75, 1].map((t) => (
        <text key={t} x={sx(t)} y={H - 18} textAnchor="middle" fontSize={9.5} fill="var(--chart-text)" fontFamily="var(--font-mono)">
          {t.toFixed(2)}
        </text>
      ))}

      <line x1={pad.l} x2={W - pad.r} y1={pad.t + ph} y2={pad.t + ph} stroke="var(--chart-axis)" strokeWidth={1.2} />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={pad.t + ph} stroke="var(--chart-axis)" strokeWidth={1.2} />
      <text x={pad.l + pw / 2} y={H - 3} textAnchor="middle" fontSize={10} fill="var(--chart-text)">
        Max Similarity to Patented Drug (Tanimoto)
      </text>
      <text
        x={12}
        y={pad.t + ph / 2}
        textAnchor="middle"
        fontSize={10}
        fill="var(--chart-text)"
        transform={`rotate(-90 12 ${pad.t + ph / 2})`}
      >
        Binding Score
      </text>

      {candidates.map((c) => {
        const cx = sx(c.patent.max_patent_similarity);
        const cy = sy(c.binding.binding_score);
        const isSel = c.compound_id === selectedId;
        const fill = isSel
          ? colors.alert
          : c.patent.patent_flag === 'Novel Scaffold'
          ? colors.good
          : c.patent.patent_flag === 'Moderate Scaffold Proximity'
          ? colors.warn
          : colors.alert;
        return (
          <circle
            key={c.compound_id}
            cx={cx}
            cy={cy}
            r={isSel ? 6.5 : 4.2}
            fill={fill}
            fillOpacity={isSel ? 1 : 0.85}
            stroke={isSel ? '#FFFFFF' : 'none'}
            strokeWidth={isSel ? 1.8 : 0}
            className="cursor-pointer"
            onClick={() => onSelect(c.compound_id)}
            onMouseEnter={() =>
              setTip({
                x: cx,
                y: cy,
                title: c.compound_id,
                detail: `Tanimoto ${c.patent.max_patent_similarity.toFixed(2)} vs ${c.patent.nearest_patent_compound}`,
              })
            }
            onMouseLeave={() => setTip(null)}
          />
        );
      })}
      <ChartTooltip tip={tip} />
    </svg>
  );
};

const PatentDistanceLollipopChart: React.FC<{
  candidates: CandidateMolecule[];
  selectedId: string;
  onSelect: (id: string) => void;
  colors: ReturnType<typeof getChartColors>;
}> = ({ candidates, selectedId, onSelect, colors }) => {
  const top = candidates.slice(0, 8);
  const W = 400;
  const H = 232;
  const labelW = 92;
  const plotW = W - labelW - 58;
  const cutX = labelW + 0.55 * plotW;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Patent Tanimoto similarity lollipop chart for top candidates">
      <line x1={cutX} x2={cutX} y1={12} y2={H - 26} stroke={colors.warn} strokeDasharray="3 3" strokeWidth={1.1} />
      <text x={cutX} y={H - 12} textAnchor="middle" fontSize={8.5} fill={colors.warn} fontFamily="var(--font-mono)">
        0.55 threshold
      </text>

      {top.map((c, idx) => {
        const y = 20 + idx * 23;
        const sim = c.patent.max_patent_similarity;
        const ex = labelW + Math.min(1, Math.max(0, sim)) * plotW;
        const isSel = c.compound_id === selectedId;
        const col =
          c.patent.patent_flag === 'Novel Scaffold'
            ? colors.good
            : c.patent.patent_flag === 'Moderate Scaffold Proximity'
            ? colors.warn
            : colors.alert;
        return (
          <g key={c.compound_id} className="cursor-pointer" onClick={() => onSelect(c.compound_id)}>
            <text
              x={labelW - 8}
              y={y + 3.5}
              textAnchor="end"
              fontSize={9.6}
              fontWeight={isSel ? 700 : 400}
              fill="var(--chart-text-strong)"
              fontFamily="var(--font-mono)"
            >
              {c.compound_id}
            </text>
            <line x1={labelW} x2={labelW + plotW} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
            <line x1={labelW} x2={ex} y1={y} y2={y} stroke={col} strokeWidth={isSel ? 3 : 2} />
            <circle cx={ex} cy={y} r={isSel ? 5.5 : 4} fill={col} />
            <text x={W - 6} y={y + 3.5} textAnchor="end" fontSize={9.2} fill="var(--chart-text)" fontFamily="var(--font-mono)">
              {sim.toFixed(2)}
            </text>
          </g>
        );
      })}
      <text x={labelW + plotW / 2} y={H - 1} textAnchor="middle" fontSize={9.5} fill="var(--chart-text)">
        Lower similarity = stronger patent novelty
      </text>
    </svg>
  );
};

// ---------------- Main Panel Component ----------------

export const ResearchPanel: React.FC<ResearchPanelProps> = ({
  targetName,
  targetChemblId,
  targetPdbId,
  selectedCandidate,
  discoveryResult,
  isRunningDiscovery = false,
  weights,
  onRunDiscovery,
  themeMode = 'light',
}) => {
  const [activePillar, setActivePillar] = useState<PillarTab>('all');
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const [pdfSaved, setPdfSaved] = useState(false);

  const colors = useMemo(() => getChartColors(themeMode), [themeMode]);

  const activeCandidate = useMemo(() => {
    if (!discoveryResult || discoveryResult.candidates.length === 0) return null;
    if (localSelectedId) {
      const found = discoveryResult.candidates.find((c) => c.compound_id === localSelectedId);
      if (found) return found;
    }
    if (selectedCandidate) {
      const found = discoveryResult.candidates.find((c) => c.compound_id === selectedCandidate.compound_id);
      if (found) return found;
    }
    return discoveryResult.candidates[0];
  }, [discoveryResult, localSelectedId, selectedCandidate]);

  const activePose: DockedPose | undefined = useMemo(() => {
    if (!discoveryResult || !activeCandidate) return undefined;
    return (
      discoveryResult.docking.docked_poses.find((p) => p.compound_id === activeCandidate.compound_id) ||
      discoveryResult.docking.docked_poses[0]
    );
  }, [discoveryResult, activeCandidate]);

  const activeRoute: RetroRoute | undefined = useMemo(() => {
    if (!discoveryResult || !activeCandidate) return undefined;
    return (
      discoveryResult.retrosynthesis.routes.find((r) => r.compound_id === activeCandidate.compound_id) ||
      discoveryResult.retrosynthesis.routes[0]
    );
  }, [discoveryResult, activeCandidate]);

  const admetCounts = useMemo(() => {
    if (!discoveryResult) return null;
    const list = discoveryResult.candidates;
    const total = Math.max(1, list.length);
    return {
      total: list.length,
      denom: total,
      ro5Pass: list.filter((c) => c.admet.lipinski_pass).length,
      veberPass: list.filter((c) => c.admet.veber_pass).length,
      herg: {
        low: list.filter((c) => c.admet.herg_risk === 'Low').length,
        mod: list.filter((c) => c.admet.herg_risk === 'Moderate').length,
        high: list.filter((c) => c.admet.herg_risk === 'High').length,
      },
      dili: {
        low: list.filter((c) => c.admet.hepatotoxicity_risk === 'Low').length,
        mod: list.filter((c) => c.admet.hepatotoxicity_risk === 'Moderate').length,
        high: list.filter((c) => c.admet.hepatotoxicity_risk === 'High').length,
      },
    };
  }, [discoveryResult]);

  const patentCounts = useMemo(() => {
    if (!discoveryResult) return null;
    const list = discoveryResult.candidates;
    const total = Math.max(1, list.length);
    return {
      total: list.length,
      denom: total,
      novel: list.filter((c) => c.patent.patent_flag === 'Novel Scaffold').length,
      moderate: list.filter((c) => c.patent.patent_flag === 'Moderate Scaffold Proximity').length,
      high: list.filter((c) => c.patent.patent_flag === 'High Patent Overlap').length,
    };
  }, [discoveryResult]);

  const handleDownloadPdf = () => {
    if (!discoveryResult || !activeCandidate) return;
    exportFourPillarPdf({
      result: discoveryResult,
      selectedCandidate: activeCandidate,
      weights,
    });
    setPdfSaved(true);
    window.setTimeout(() => setPdfSaved(false), 2400);
  };

  if (!discoveryResult || !activeCandidate) {
    return (
      <section className="hf-card border hf-border rounded-lg p-10 sm:p-14 text-center space-y-4">
        <FlaskConical className="w-8 h-8 mx-auto hf-text-muted stroke-[1.5]" />
        <div className="space-y-1.5 max-w-lg mx-auto">
          <h2 className="text-xl font-display font-semibold hf-text">
            Four-Pillar Compound Analysis Report
          </h2>
          <p className="text-sm hf-text-secondary leading-relaxed">
            Run a discovery batch to generate diagrams, graphs, and a downloadable PDF dossier covering Target Protein Binding, Synthetic Accessibility, ADMET Properties, and Patent Landscape Considerations.
          </p>
        </div>
        {onRunDiscovery && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onRunDiscovery}
              disabled={isRunningDiscovery}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md text-white bg-[#1E3A5F] hover:bg-[#162C49] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isRunningDiscovery ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              <span>{isRunningDiscovery ? 'Running Discovery...' : 'Run Discovery Analysis'}</span>
            </button>
          </div>
        )}
      </section>
    );
  }

  const tabs: Array<{ id: PillarTab; label: string }> = [
    { id: 'all', label: 'All 4 Pillars' },
    { id: 'binding', label: '1. Target Binding' },
    { id: 'synthesis', label: '2. Synthetic Accessibility' },
    { id: 'admet', label: '3. ADMET Properties' },
    { id: 'patent', label: '4. Patent Landscape' },
  ];

  const show = (tab: Exclude<PillarTab, 'all'>) => activePillar === 'all' || activePillar === tab;

  const profileBars = [
    {
      label: 'Target Protein Binding',
      value: activeCandidate.binding.binding_score,
      mean: discoveryResult.evaluation.objective_stats.binding.mean,
      color: colors.binding,
      summary: `pIC50 ${activeCandidate.binding.predicted_pic50.toFixed(2)}`,
    },
    {
      label: 'Synthetic Accessibility',
      value: activeCandidate.sa.sa_normalized,
      mean: discoveryResult.evaluation.objective_stats.sa.mean,
      color: colors.synthesis,
      summary: `SA ${activeCandidate.sa.sa_score.toFixed(1)}/10`,
    },
    {
      label: 'ADMET Properties',
      value: activeCandidate.admet.admet_score,
      mean: discoveryResult.evaluation.objective_stats.admet.mean,
      color: colors.admet,
      summary: activeCandidate.admet.lipinski_pass ? 'Ro5 Pass' : 'Ro5 Fail',
    },
    {
      label: 'Patent Novelty',
      value: activeCandidate.patent.patent_novelty,
      mean: discoveryResult.evaluation.objective_stats.patent.mean,
      color: colors.patent,
      summary: `Tanimoto ${activeCandidate.patent.max_patent_similarity.toFixed(2)}`,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Editorial Report Header (Flat, zero-pill, scientific dossier style) */}
      <section className="hf-card border hf-border rounded-lg p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b hf-border-subtle pb-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs hf-text-muted font-mono">
              <span>{discoveryResult.target.target_id}</span>
              <span aria-hidden="true">·</span>
              <span>{discoveryResult.target.chembl_id || targetChemblId}</span>
              <span aria-hidden="true">·</span>
              <span>PDB {discoveryResult.target.pdb_id || targetPdbId}</span>
              <span aria-hidden="true">·</span>
              <span>UniProt {discoveryResult.target.uniprot_id}</span>
              <span aria-hidden="true">·</span>
              <span>{discoveryResult.candidates.length} ranked compounds</span>
            </div>
            <h1 className="text-2xl font-display font-bold hf-text tracking-tight text-balance">
              Four-Pillar Deep Analysis — {discoveryResult.target.name || targetName}
            </h1>
            <p className="text-sm hf-text-secondary max-w-3xl leading-relaxed">
              Quantitative diagrams and comparative data across target protein binding, synthetic accessibility, ADMET safety screening, and patent landscape proximity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <label htmlFor="deep-compound-select" className="sr-only">
              Select compound to inspect
            </label>
            <select
              id="deep-compound-select"
              value={activeCandidate.compound_id}
              onChange={(e) => setLocalSelectedId(e.target.value)}
              className="px-3 py-2 text-xs font-mono hf-surface-2 border hf-border rounded-md hf-text focus:outline-none focus:border-[#1E3A5F]"
            >
              {discoveryResult.candidates.map((c) => (
                <option key={c.compound_id} value={c.compound_id}>
                  #{c.rank} {c.compound_id} ({c.composite_score.toFixed(3)})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-md text-white bg-[#1E3A5F] hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {pdfSaved ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              <span>{pdfSaved ? 'PDF Downloaded' : 'Download PDF Report'}</span>
            </button>
          </div>
        </div>

        {/* Selected Compound Profile + 4-Pillar Comparison Bars */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 flex flex-col sm:flex-row items-center gap-5">
            <div className="w-44 shrink-0 border hf-border rounded-md overflow-hidden bg-white dark:bg-slate-900">
              <MoleculeSvg smiles={activeCandidate.smiles} height={132} />
            </div>
            <div className="space-y-1.5 min-w-0 w-full">
              <div className="text-xs hf-text-muted font-mono">
                Rank #{activeCandidate.rank} · {activeCandidate.scaffold_name || 'De Novo Scaffold'}
              </div>
              <div className="text-lg font-mono font-bold hf-text">{activeCandidate.compound_id}</div>
              <div className="text-xs hf-text-secondary font-mono">
                {activeCandidate.descriptors.formula} · MW {activeCandidate.descriptors.mw.toFixed(1)} Da · Overall{' '}
                <strong className="hf-text tabular-nums">{activeCandidate.composite_score.toFixed(3)}</strong>
              </div>
              <p className="text-[11px] font-mono hf-text-muted break-all leading-snug pt-1">
                {activeCandidate.smiles}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3 lg:border-l hf-border-subtle lg:pl-6">
            <div className="flex items-center justify-between text-xs hf-text-muted">
              <span>Selected compound score (0.00–1.00)</span>
              <span>Vertical mark = batch average</span>
            </div>
            <div className="space-y-2.5">
              {profileBars.map((bar) => (
                <div key={bar.label} className="grid grid-cols-12 items-center gap-3">
                  <span className="col-span-4 text-xs font-medium hf-text truncate">{bar.label}</span>
                  <div className="col-span-5 relative h-2.5 bg-slate-100 dark:bg-slate-800 reading:bg-[#EAE0CE] rounded-xs">
                    <div
                      className="h-full rounded-xs transition-all duration-300"
                      style={{
                        width: `${Math.max(2, Math.min(100, bar.value * 100))}%`,
                        backgroundColor: bar.color,
                      }}
                    />
                    <span
                      className="absolute -top-1 -bottom-1 w-0.5 bg-slate-900 dark:bg-slate-100"
                      style={{ left: `${Math.max(0, Math.min(100, bar.mean * 100))}%` }}
                      title={`Run average: ${bar.mean.toFixed(2)}`}
                    />
                  </div>
                  <div className="col-span-3 text-right font-mono text-xs tabular-nums hf-text">
                    {bar.value.toFixed(2)}{' '}
                    <span className="text-[11px] hf-text-muted hidden sm:inline">({bar.summary})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Clean editorial underline navigation tabs */}
        <nav aria-label="Analysis pillar sections" className="flex overflow-x-auto gap-6 border-t hf-border-subtle pt-3">
          {tabs.map((t) => {
            const active = activePillar === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActivePillar(t.id)}
                className={`pb-2 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'font-semibold hf-text border-[#1E3A5F] dark:border-blue-400'
                    : 'font-normal hf-text-muted border-transparent hover:hf-text'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
      </section>

      {/* ==================== PILLAR 1: TARGET PROTEIN BINDING ==================== */}
      {show('binding') && (
        <section id="pillar-binding" className="hf-card border hf-border rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b hf-border-subtle pb-4">
            <div>
              <h2 className="text-lg font-display font-semibold hf-text">
                1. Target Protein Binding
              </h2>
              <p className="text-xs sm:text-sm hf-text-secondary mt-1 max-w-3xl">
                Predicted potency (pIC50), binding energy breakdown, and active-site residue interactions inside PDB {discoveryResult.target.pdb_id}. Click any data point in the scatter plot to switch the inspected compound.
              </p>
            </div>
            <div className="text-xs font-mono hf-text-muted shrink-0 tabular-nums">
              Mean pIC50: {(
                discoveryResult.candidates.reduce((a, c) => a + c.binding.predicted_pic50, 0) /
                Math.max(1, discoveryResult.candidates.length)
              ).toFixed(2)}{' '}
              · Best Kd: {Math.min(...discoveryResult.candidates.map((c) => c.binding.predicted_kd_nm)).toFixed(1)} nM
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold hf-text">Binding Score vs. Predicted pIC50</h3>
                <span className="hf-text-muted">Red = Selected · Navy = Pareto</span>
              </div>
              <BindingScatterChart
                candidates={discoveryResult.candidates}
                selectedId={activeCandidate.compound_id}
                onSelect={setLocalSelectedId}
                colors={colors}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold hf-text">
                  Energy Breakdown — {activePose?.compound_id || activeCandidate.compound_id} (kcal/mol)
                </h3>
                {activePose && (
                  <span className="font-mono hf-text-muted tabular-nums">
                    Total: {activePose.docking_affinity_kcal_mol.toFixed(2)} kcal/mol
                  </span>
                )}
              </div>
              <EnergyBreakdownChart pose={activePose} colors={colors} />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2 border-t hf-border-subtle">
            <div className="lg:col-span-5 space-y-2">
              <h3 className="text-xs font-semibold hf-text">Active-Site Pocket Contact Schematic</h3>
              <PocketContactSchematic
                pose={activePose}
                compoundId={activePose?.compound_id || activeCandidate.compound_id}
                pdbId={discoveryResult.target.pdb_id}
                colors={colors}
              />
              {activePose && (
                <p className="text-[11px] font-mono hf-text-muted">
                  Pose RMSD: {activePose.pose_rmsd_a.toFixed(2)} Å · Ligand efficiency: {activePose.ligand_efficiency.toFixed(2)} · Confidence: {activePose.pose_confidence}
                </p>
              )}
            </div>

            <div className="lg:col-span-7 overflow-x-auto">
              <h3 className="text-xs font-semibold hf-text mb-2">Top Candidates by Binding Metrics</h3>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b hf-border text-left hf-text-muted">
                    <th className="py-2 pr-3 font-medium">Compound</th>
                    <th className="py-2 px-2 font-medium text-right">Score</th>
                    <th className="py-2 px-2 font-medium text-right">pIC50</th>
                    <th className="py-2 px-2 font-medium text-right">Est. Kd (nM)</th>
                    <th className="py-2 px-2 font-medium text-right">Affinity</th>
                    <th className="py-2 pl-2 font-medium">Nearest Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9] font-mono tabular-nums">
                  {discoveryResult.candidates.slice(0, 8).map((c) => {
                    const pose = discoveryResult.docking.docked_poses.find((p) => p.compound_id === c.compound_id);
                    const isSel = c.compound_id === activeCandidate.compound_id;
                    return (
                      <tr
                        key={c.compound_id}
                        onClick={() => setLocalSelectedId(c.compound_id)}
                        className={`cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-slate-100 dark:bg-slate-800/70 reading:bg-[#EFE4CE]'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 reading:hover:bg-[#F5EDE0]'
                        }`}
                      >
                        <td className="py-2 pr-3 font-semibold hf-text">{c.compound_id}</td>
                        <td className="py-2 px-2 text-right hf-text">{c.binding.binding_score.toFixed(3)}</td>
                        <td className="py-2 px-2 text-right hf-text">{c.binding.predicted_pic50.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right hf-text-secondary">{c.binding.predicted_kd_nm.toFixed(1)}</td>
                        <td className="py-2 px-2 text-right hf-text-secondary">
                          {pose ? `${pose.docking_affinity_kcal_mol.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-2 pl-2 hf-text-muted">{c.binding.nearest_active_id}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ==================== PILLAR 2: SYNTHETIC ACCESSIBILITY ==================== */}
      {show('synthesis') && (
        <section id="pillar-synthesis" className="hf-card border hf-border rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b hf-border-subtle pb-4">
            <div>
              <h2 className="text-lg font-display font-semibold hf-text">
                2. Synthetic Accessibility
              </h2>
              <p className="text-xs sm:text-sm hf-text-secondary mt-1 max-w-3xl">
                Ease of laboratory synthesis scored from 1 (simple) to 10 (complex), alongside step-by-step retrosynthetic disconnections and estimated overall yields.
              </p>
            </div>
            <div className="text-xs font-mono hf-text-muted shrink-0 tabular-nums">
              {activeCandidate.compound_id} SA: {activeCandidate.sa.sa_score.toFixed(1)}/10 · {activeCandidate.sa.complexity_class} · {activeCandidate.sa.chiral_centers} chiral center(s)
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold hf-text">Batch SA Score Distribution</h3>
              <SaHistogramChart bins={discoveryResult.evaluation.distributions.sa} colors={colors} />
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold hf-text">Estimated Overall Yield — Validated Routes</h3>
              <RouteYieldChart
                routes={discoveryResult.retrosynthesis.routes}
                selectedId={activeCandidate.compound_id}
                onSelect={setLocalSelectedId}
                colors={colors}
              />
            </div>
          </div>

          {/* Retrosynthesis Step Flowchart */}
          <div className="space-y-3 pt-2 border-t hf-border-subtle">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold hf-text">
                Retrosynthetic Pathway Diagram — {activeRoute?.compound_id || activeCandidate.compound_id}
              </h3>
              {activeRoute && !activeRoute.blocked_by_safety && (
                <span className="text-xs font-mono hf-text-muted tabular-nums">
                  {activeRoute.step_count ?? activeRoute.steps.length} steps · Overall yield: {activeRoute.overall_yield_pct?.toFixed(1) ?? '—'}% · Commercial precursors:{' '}
                  {activeRoute.commercial_building_blocks ? 'Yes' : 'Verify'}
                </span>
              )}
            </div>

            {activeRoute?.blocked_by_safety ? (
              <div className="flex items-start gap-2.5 p-4 border border-rose-200 dark:border-rose-800 rounded-md text-xs text-rose-900 dark:text-rose-200 bg-rose-50/60 dark:bg-rose-950/30">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Route generation halted by safety policy: {activeRoute.safety_reason || 'Restricted scaffold detected.'}</span>
              </div>
            ) : activeRoute && activeRoute.steps.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
                {activeRoute.steps.map((st, idx) => (
                  <div key={st.step} className="relative flex items-stretch">
                    <div className="flex-1 p-4 hf-surface-2 border hf-border rounded-md space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="font-semibold" style={{ color: colors.synthesis }}>
                          Step {st.step}
                        </span>
                        <span className="hf-text-muted tabular-nums">{st.estimated_yield_pct}% yield</span>
                      </div>
                      <div className="text-sm font-semibold hf-text leading-snug">{st.reaction}</div>
                      <p className="text-xs hf-text-secondary leading-relaxed">{st.disconnection}</p>
                      <div className="text-[11px] hf-text-muted pt-1 border-t hf-border-subtle">
                        <span className="font-medium hf-text-secondary">Conditions:</span> {st.conditions}
                      </div>
                      {st.precursors.length > 0 && (
                        <div className="text-[11px] hf-text-muted">
                          <span className="font-medium hf-text-secondary">Inputs:</span> {st.precursors.join(', ')}
                        </div>
                      )}
                    </div>
                    {idx < activeRoute.steps.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="hidden lg:flex items-center justify-center w-4 -mr-4 z-10 hf-text-muted text-sm font-bold"
                      >
                        →
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs hf-text-muted py-4">
                Detailed multi-step routes are generated for the top validated candidates in the run.
              </p>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b hf-border text-left hf-text-muted">
                  <th className="py-2 pr-3 font-medium">Compound</th>
                  <th className="py-2 px-2 font-medium text-right">SA (1–10)</th>
                  <th className="py-2 px-2 font-medium">Complexity</th>
                  <th className="py-2 px-2 font-medium text-right">Chiral Ctr.</th>
                  <th className="py-2 px-2 font-medium text-right">Steps</th>
                  <th className="py-2 px-2 font-medium text-right">Overall Yield</th>
                  <th className="py-2 pl-2 font-medium">Route Feasibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9] font-mono tabular-nums">
                {discoveryResult.candidates.slice(0, 8).map((c) => {
                  const rt = discoveryResult.retrosynthesis.routes.find((r) => r.compound_id === c.compound_id);
                  const isSel = c.compound_id === activeCandidate.compound_id;
                  return (
                    <tr
                      key={c.compound_id}
                      onClick={() => setLocalSelectedId(c.compound_id)}
                      className={`cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-slate-100 dark:bg-slate-800/70 reading:bg-[#EFE4CE]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 reading:hover:bg-[#F5EDE0]'
                      }`}
                    >
                      <td className="py-2 pr-3 font-semibold hf-text">{c.compound_id}</td>
                      <td className="py-2 px-2 text-right hf-text">{c.sa.sa_score.toFixed(1)}</td>
                      <td className="py-2 px-2 font-sans hf-text-secondary">{c.sa.complexity_class}</td>
                      <td className="py-2 px-2 text-right hf-text-secondary">{c.sa.chiral_centers}</td>
                      <td className="py-2 px-2 text-right hf-text-secondary">{rt?.step_count ?? '—'}</td>
                      <td className="py-2 px-2 text-right hf-text-secondary">
                        {rt?.overall_yield_pct !== undefined ? `${rt.overall_yield_pct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2 pl-2 hf-text-muted">
                        {rt?.blocked_by_safety
                          ? 'Blocked'
                          : rt?.route_feasibility_score !== undefined
                          ? rt.route_feasibility_score.toFixed(2)
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== PILLAR 3: ADMET PROPERTIES ==================== */}
      {show('admet') && admetCounts && (
        <section id="pillar-admet" className="hf-card border hf-border rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b hf-border-subtle pb-4">
            <div>
              <h2 className="text-lg font-display font-semibold hf-text">
                3. ADMET Properties
              </h2>
              <p className="text-xs sm:text-sm hf-text-secondary mt-1 max-w-3xl">
                Oral absorption rules (Lipinski Rule of 5 and Veber limits), cardiotoxicity (hERG), and liver toxicity (DILI) screening across all ranked candidates.
              </p>
            </div>
            <div className="text-xs font-mono hf-text-muted shrink-0 tabular-nums">
              Ro5 Pass: {admetCounts.ro5Pass}/{admetCounts.total} · Veber Pass: {admetCounts.veberPass}/{admetCounts.total}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold hf-text">
                  Oral Drug-Likeness Profile — {activeCandidate.compound_id}
                </h3>
                <span className="hf-text-muted">Dashed = Lipinski / Veber limit</span>
              </div>
              <AdmetRadarChart candidate={activeCandidate} colors={colors} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold hf-text">Molecular Weight vs. cLogP Window</h3>
                <span className="hf-text-muted">Red = Selected · Teal = Pass</span>
              </div>
              <MwClogpScatterChart
                candidates={discoveryResult.candidates}
                selectedId={activeCandidate.compound_id}
                onSelect={setLocalSelectedId}
                colors={colors}
              />
            </div>
          </div>

          {/* Safety Risk Distribution Bars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t hf-border-subtle">
            {[
              {
                title: 'hERG Cardiotoxicity Risk',
                low: admetCounts.herg.low,
                mod: admetCounts.herg.mod,
                high: admetCounts.herg.high,
              },
              {
                title: 'Hepatotoxicity (DILI) Risk',
                low: admetCounts.dili.low,
                mod: admetCounts.dili.mod,
                high: admetCounts.dili.high,
              },
            ].map((item) => (
              <div key={item.title} className="space-y-2">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold hf-text">{item.title}</span>
                  <span className="font-mono hf-text-muted tabular-nums">
                    {item.low} Low · {item.mod} Moderate · {item.high} High
                  </span>
                </div>
                <div className="h-3.5 w-full flex rounded-xs overflow-hidden bg-slate-100 dark:bg-slate-800">
                  {item.low > 0 && (
                    <div
                      style={{
                        width: `${(item.low / admetCounts.denom) * 100}%`,
                        backgroundColor: colors.good,
                      }}
                    />
                  )}
                  {item.mod > 0 && (
                    <div
                      style={{
                        width: `${(item.mod / admetCounts.denom) * 100}%`,
                        backgroundColor: colors.warn,
                      }}
                    />
                  )}
                  {item.high > 0 && (
                    <div
                      style={{
                        width: `${(item.high / admetCounts.denom) * 100}%`,
                        backgroundColor: colors.alert,
                      }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b hf-border text-left hf-text-muted">
                  <th className="py-2 pr-3 font-medium">Compound</th>
                  <th className="py-2 px-2 font-medium text-right">MW</th>
                  <th className="py-2 px-2 font-medium text-right">cLogP</th>
                  <th className="py-2 px-2 font-medium text-right">TPSA</th>
                  <th className="py-2 px-2 font-medium text-right">QED</th>
                  <th className="py-2 px-2 font-medium">Ro5</th>
                  <th className="py-2 px-2 font-medium">Veber</th>
                  <th className="py-2 px-2 font-medium">hERG</th>
                  <th className="py-2 pl-2 font-medium">DILI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9] font-mono tabular-nums">
                {discoveryResult.candidates.slice(0, 8).map((c) => {
                  const isSel = c.compound_id === activeCandidate.compound_id;
                  return (
                    <tr
                      key={c.compound_id}
                      onClick={() => setLocalSelectedId(c.compound_id)}
                      className={`cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-slate-100 dark:bg-slate-800/70 reading:bg-[#EFE4CE]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 reading:hover:bg-[#F5EDE0]'
                      }`}
                    >
                      <td className="py-2 pr-3 font-semibold hf-text">{c.compound_id}</td>
                      <td className="py-2 px-2 text-right hf-text">{c.descriptors.mw.toFixed(1)}</td>
                      <td className="py-2 px-2 text-right hf-text">{c.descriptors.clogp.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right hf-text-secondary">{c.descriptors.tpsa.toFixed(1)}</td>
                      <td className="py-2 px-2 text-right hf-text-secondary">{c.descriptors.qed.toFixed(2)}</td>
                      <td className="py-2 px-2 font-sans hf-text">{c.admet.lipinski_pass ? 'Pass' : `Fail (${c.admet.lipinski_violations})`}</td>
                      <td className="py-2 px-2 font-sans hf-text-secondary">{c.admet.veber_pass ? 'Pass' : 'Fail'}</td>
                      <td className="py-2 px-2 font-sans hf-text-secondary">{c.admet.herg_risk}</td>
                      <td className="py-2 pl-2 font-sans hf-text-secondary">{c.admet.hepatotoxicity_risk}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== PILLAR 4: PATENT LANDSCAPE ==================== */}
      {show('patent') && patentCounts && (
        <section id="pillar-patent" className="hf-card border hf-border rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b hf-border-subtle pb-4">
            <div>
              <h2 className="text-lg font-display font-semibold hf-text">
                4. Patent Landscape Considerations
              </h2>
              <p className="text-xs sm:text-sm hf-text-secondary mt-1 max-w-3xl">
                Fingerprint Tanimoto comparison against {discoveryResult.patent_library_size} patented reference compounds. Values below 0.55 indicate higher structural novelty relative to existing claims.
              </p>
            </div>
            <div className="text-xs font-mono hf-text-muted shrink-0 tabular-nums">
              Novel Scaffolds: {patentCounts.novel}/{patentCounts.total}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold hf-text">Patent Similarity vs. Binding Score</h3>
                <span className="hf-text-muted">Top-left = potent &amp; novel</span>
              </div>
              <PatentQuadrantChart
                candidates={discoveryResult.candidates}
                selectedId={activeCandidate.compound_id}
                onSelect={setLocalSelectedId}
                colors={colors}
              />
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold hf-text">Nearest Patented Compound Similarity (Top 8)</h3>
              <PatentDistanceLollipopChart
                candidates={discoveryResult.candidates}
                selectedId={activeCandidate.compound_id}
                onSelect={setLocalSelectedId}
                colors={colors}
              />
            </div>
          </div>

          {/* Classification Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2 border-t hf-border-subtle">
            {[
              { label: 'Novel Scaffold', count: patentCounts.novel, color: colors.good },
              { label: 'Moderate Scaffold Proximity', count: patentCounts.moderate, color: colors.warn },
              { label: 'High Patent Overlap', count: patentCounts.high, color: colors.alert },
            ].map((item) => {
              const pct = ((item.count / patentCounts.denom) * 100).toFixed(1);
              return (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-medium hf-text">{item.label}</span>
                    <span className="font-mono hf-text-muted tabular-nums">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        width: `${(item.count / patentCounts.denom) * 100}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b hf-border text-left hf-text-muted">
                  <th className="py-2 pr-3 font-medium">Compound</th>
                  <th className="py-2 px-2 font-medium text-right">Novelty</th>
                  <th className="py-2 px-2 font-medium text-right">Tanimoto</th>
                  <th className="py-2 px-2 font-medium">Nearest Drug</th>
                  <th className="py-2 px-2 font-medium">Patent No.</th>
                  <th className="py-2 px-2 font-medium">Assignee</th>
                  <th className="py-2 pl-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9] font-mono tabular-nums">
                {discoveryResult.candidates.slice(0, 8).map((c) => {
                  const isSel = c.compound_id === activeCandidate.compound_id;
                  return (
                    <tr
                      key={c.compound_id}
                      onClick={() => setLocalSelectedId(c.compound_id)}
                      className={`cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-slate-100 dark:bg-slate-800/70 reading:bg-[#EFE4CE]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 reading:hover:bg-[#F5EDE0]'
                      }`}
                    >
                      <td className="py-2 pr-3 font-semibold hf-text">{c.compound_id}</td>
                      <td className="py-2 px-2 text-right hf-text">{c.patent.patent_novelty.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right hf-text-secondary">{c.patent.max_patent_similarity.toFixed(2)}</td>
                      <td className="py-2 px-2 font-sans hf-text">{c.patent.nearest_patent_compound}</td>
                      <td className="py-2 px-2 hf-text-secondary">{c.patent.nearest_patent_number}</td>
                      <td className="py-2 px-2 font-sans hf-text-secondary">{c.patent.nearest_patent_assignee}</td>
                      <td className="py-2 pl-2 font-sans hf-text-muted">{c.patent.nearest_patent_status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Report Footer & PDF Export Bar */}
      <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t hf-border pt-5 pb-2">
        <p className="text-xs hf-text-muted max-w-2xl leading-relaxed">
          All diagrams, scores, and tables are computed locally from the active discovery dataset ({discoveryResult.docking.engine_mode}; {discoveryResult.retrosynthesis.engine_mode}). Patent comparisons reference the built-in compound library and should be verified against live patent offices and wet-lab testing before filing.
        </p>
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-md text-white bg-[#1E3A5F] hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {pdfSaved ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
          <span>{pdfSaved ? 'PDF Downloaded' : 'Download Full PDF Report'}</span>
        </button>
      </footer>
    </div>
  );
};
