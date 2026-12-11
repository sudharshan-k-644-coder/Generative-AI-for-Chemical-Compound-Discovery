import React, { useMemo, useState } from 'react';
import { CandidateMolecule, DiscoveryRunResponse, EpochTelemetry, HistogramBin } from '../types/discovery';
import { PillNav, PillNavItem, PillNavTheme } from './PillNav';

interface EvaluationViewProps {
  result: DiscoveryRunResponse;
  themeMode?: PillNavTheme;
  onInspectCandidate?: (compoundId: string) => void;
}

type AxisMetric = 'binding' | 'sa' | 'admet' | 'patent';

const AXIS_LABELS: Record<AxisMetric, string> = {
  binding: 'Target Binding Score',
  sa: 'Synthetic Accessibility (Norm.)',
  admet: 'ADMET Drug-Likeness',
  patent: 'Patent Landscape Novelty',
};

function getCandidateMetric(c: CandidateMolecule, key: AxisMetric): number {
  if (key === 'binding') return c.binding.binding_score;
  if (key === 'sa') return c.sa.sa_normalized;
  if (key === 'admet') return c.admet.admet_score;
  return c.patent.patent_novelty;
}

export const EvaluationView: React.FC<EvaluationViewProps> = ({
  result,
  themeMode = 'light',
  onInspectCandidate,
}) => {
  const [chartMode, setChartMode] = useState<'composite' | 'objectives'>('composite');
  const [hoverEpochIdx, setHoverEpochIdx] = useState<number | null>(null);

  const chartModeItems: PillNavItem[] = useMemo(
    () => [
      { id: 'composite', label: 'Reward & Rates' },
      { id: 'objectives', label: '4 Objectives' },
    ],
    []
  );

  const [xAxis, setXAxis] = useState<AxisMetric>('binding');
  const [yAxis, setYAxis] = useState<AxisMetric>('admet');
  const [hoverCandId, setHoverCandId] = useState<string | null>(null);

  const history = result.epoch_history;

  const hoveredEpoch: EpochTelemetry | null =
    hoverEpochIdx !== null ? history[hoverEpochIdx] : history[history.length - 1] || null;

  const hoveredCandidate = useMemo(
    () =>
      result.candidates.find((c) => c.compound_id === hoverCandId) ||
      result.candidates[0] ||
      null,
    [result.candidates, hoverCandId]
  );

  // SVG Trajectory geometry
  const trajW = 600;
  const trajH = 260;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = trajW - padL - padR;
  const plotH = trajH - padT - padB;
  const xEp = (i: number) =>
    history.length <= 1 ? padL + plotW / 2 : padL + (i / (history.length - 1)) * plotW;
  const yVal = (v: number) => padT + (1 - Math.max(0, Math.min(1, v))) * plotH;
  const linePath = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xEp(i).toFixed(1)} ${yVal(v).toFixed(1)}`).join(' ');

  // SVG Scatter geometry
  const scatW = 540;
  const scatH = 260;
  const sPadL = 46;
  const sPadR = 20;
  const sPadT = 18;
  const sPadB = 36;
  const sPlotW = scatW - sPadL - sPadR;
  const sPlotH = scatH - sPadT - sPadB;
  const sx = (v: number) => sPadL + Math.max(0, Math.min(1, v)) * sPlotW;
  const sy = (v: number) => sPadT + (1 - Math.max(0, Math.min(1, v))) * sPlotH;

  const evalMetrics = result.evaluation;

  return (
    <div className="space-y-6">
      {/* 5 Benchmark KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Chemical Validity',
            value: `${(evalMetrics.validity * 100).toFixed(1)}%`,
            sub: `${evalMetrics.valid_count} / ${evalMetrics.total_sampled} sampled`,
            pct: evalMetrics.validity * 100,
            color: '#2563EB',
          },
          {
            label: 'Uniqueness',
            value: `${(evalMetrics.uniqueness * 100).toFixed(1)}%`,
            sub: `${evalMetrics.unique_count} canonical structures`,
            pct: evalMetrics.uniqueness * 100,
            color: '#0891B2',
          },
          {
            label: 'Scaffold Novelty',
            value: `${(evalMetrics.novelty * 100).toFixed(1)}%`,
            sub: 'Absent from ChEMBL & patents',
            pct: evalMetrics.novelty * 100,
            color: '#059669',
          },
          {
            label: 'Internal Diversity',
            value: evalMetrics.internal_diversity.toFixed(3),
            sub: '1 - mean pairwise Tanimoto',
            pct: evalMetrics.internal_diversity * 100,
            color: '#4F46E5',
          },
          {
            label: 'Safety Exclusions',
            value: String(evalMetrics.safety_excluded_count),
            sub: `${evalMetrics.pareto_front_count} Pareto-optimal hits`,
            pct: Math.min(100, evalMetrics.safety_excluded_count * 20),
            color: '#D97706',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="hf-card border hf-border rounded-xl p-4 space-y-2 shadow-xs">
            <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
              {kpi.label}
            </div>
            <div className="text-2xl font-mono font-bold tabular-nums kpi-value hf-text">
              {kpi.value}
            </div>
            <div className="w-full h-1.5 hf-surface-3 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(4, kpi.pct)}%`, backgroundColor: kpi.color }}
              />
            </div>
            <div className="text-xs font-mono hf-text-muted">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Primary Visual Analytics: RL Trajectory + Pareto Tradeoff Scatter */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Left: RL Optimization Trajectory */}
        <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold hf-text">RL Policy Learning Trajectory</h2>
              <p className="text-xs hf-text-muted">
                Hover over epochs to inspect reward convergence and individual criteria
              </p>
            </div>
            <PillNav
              items={chartModeItems}
              activeIndex={chartModeItems.findIndex((item) => item.id === chartMode)}
              onItemClick={(item) => {
                if (item.id) setChartMode(item.id as 'composite' | 'objectives');
              }}
              theme={themeMode}
              layout="joined"
              size="sm"
              surface="solid"
              itemStyle="plain"
              hoverEffect="glide"
              indicator="pill"
              collapse="never"
              intro={false}
              ariaLabel="Trajectory chart mode"
            />
          </div>

          {hoveredEpoch && (
            <div className="px-3 py-2 hf-surface-2 border hf-border rounded-lg text-xs font-mono tabular-nums flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold hf-text">Epoch {hoveredEpoch.epoch}</span>
              {chartMode === 'composite' ? (
                <span className="hf-text-secondary">
                  Reward {hoveredEpoch.mean_reward.toFixed(3)} · Valid {(hoveredEpoch.validity_rate * 100).toFixed(0)}% · Novel {(hoveredEpoch.novelty_rate * 100).toFixed(0)}%
                </span>
              ) : (
                <span className="hf-text-secondary">
                  Bind {hoveredEpoch.mean_binding.toFixed(2)} · SA {hoveredEpoch.mean_sa.toFixed(2)} · ADMET {hoveredEpoch.mean_admet.toFixed(2)} · Pat {hoveredEpoch.mean_patent.toFixed(2)}
                </span>
              )}
            </div>
          )}

          <svg
            viewBox={`0 0 ${trajW} ${trajH}`}
            className="w-full h-auto border hf-border-subtle rounded-lg hf-card"
            onMouseLeave={() => setHoverEpochIdx(null)}
          >
            {[0.2, 0.4, 0.6, 0.8, 1.0].map((tick) => (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={yVal(tick)}
                  x2={trajW - padR}
                  y2={yVal(tick)}
                  stroke="var(--chart-grid, #F1F5F9)"
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={yVal(tick) + 3}
                  textAnchor="end"
                  fontSize={10}
                  fontFamily="IBM Plex Mono, monospace"
                  fill="var(--chart-text, #64748B)"
                >
                  {tick.toFixed(1)}
                </text>
              </g>
            ))}

            {chartMode === 'composite' ? (
              <>
                <path
                  d={linePath(history.map((h) => h.validity_rate))}
                  fill="none"
                  stroke="#0891B2"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                />
                <path
                  d={linePath(history.map((h) => h.novelty_rate))}
                  fill="none"
                  stroke="#059669"
                  strokeWidth={2}
                  strokeDasharray="3 3"
                />
                <path
                  d={linePath(history.map((h) => h.mean_reward))}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth={2.6}
                />
              </>
            ) : (
              <>
                <path d={linePath(history.map((h) => h.mean_binding))} fill="none" stroke="#2563EB" strokeWidth={2.3} />
                <path d={linePath(history.map((h) => h.mean_sa))} fill="none" stroke="#0891B2" strokeWidth={2.3} />
                <path d={linePath(history.map((h) => h.mean_admet))} fill="none" stroke="#059669" strokeWidth={2.3} />
                <path d={linePath(history.map((h) => h.mean_patent))} fill="none" stroke="#D97706" strokeWidth={2.3} />
              </>
            )}

            {hoverEpochIdx !== null && (
              <line
                x1={xEp(hoverEpochIdx)}
                y1={padT}
                x2={xEp(hoverEpochIdx)}
                y2={trajH - padB}
                stroke="var(--chart-axis, #94A3B8)"
                strokeDasharray="2 2"
              />
            )}

            {history.map((ep, i) => (
              <g key={ep.epoch}>
                <circle
                  cx={xEp(i)}
                  cy={yVal(chartMode === 'composite' ? ep.mean_reward : ep.mean_binding)}
                  r={3.5}
                  fill="#2563EB"
                />
                <text
                  x={xEp(i)}
                  y={trajH - 10}
                  textAnchor="middle"
                  fontSize={10}
                  fontFamily="IBM Plex Mono, monospace"
                  fill="var(--chart-text, #64748B)"
                >
                  E{ep.epoch}
                </text>
                <rect
                  x={xEp(i) - 22}
                  y={padT}
                  width={44}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverEpochIdx(i)}
                />
              </g>
            ))}
          </svg>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono hf-text-secondary">
            {chartMode === 'composite' ? (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-blue-600 inline-block" /> Mean Reward
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 border-t-2 border-dashed border-cyan-600 inline-block" /> Validity
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 border-t-2 border-dashed border-emerald-600 inline-block" /> Novelty
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-blue-600 inline-block" /> Binding
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-cyan-600 inline-block" /> SA Ease
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-emerald-600 inline-block" /> ADMET
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-amber-600 inline-block" /> Patent Novelty
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: Interactive Multi-Objective Pareto Tradeoff Scatter Plot */}
        <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold hf-text">Pareto Objective Tradeoff Space</h2>
              <p className="text-xs hf-text-muted">
                Compare any two optimization criteria across all safe candidates
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={xAxis}
                onChange={(e) => setXAxis(e.target.value as AxisMetric)}
                className="px-2 py-1 hf-surface-2 border hf-border rounded-md font-mono hf-text-secondary"
                aria-label="X Axis Metric"
              >
                <option value="binding">X: Binding</option>
                <option value="sa">X: SA Ease</option>
                <option value="admet">X: ADMET</option>
                <option value="patent">X: Patent</option>
              </select>
              <select
                value={yAxis}
                onChange={(e) => setYAxis(e.target.value as AxisMetric)}
                className="px-2 py-1 hf-surface-2 border hf-border rounded-md font-mono hf-text-secondary"
                aria-label="Y Axis Metric"
              >
                <option value="admet">Y: ADMET</option>
                <option value="binding">Y: Binding</option>
                <option value="sa">Y: SA Ease</option>
                <option value="patent">Y: Patent</option>
              </select>
            </div>
          </div>

          {hoveredCandidate && (
            <div className="px-3 py-2 hf-surface-2 border hf-border rounded-lg text-xs font-mono tabular-nums flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold hf-text">
                {hoveredCandidate.compound_id} {hoveredCandidate.pareto_optimal ? '· Pareto Optimal' : ''}
              </span>
              <span className="hf-text-secondary">
                {xAxis.toUpperCase()} {getCandidateMetric(hoveredCandidate, xAxis).toFixed(2)} ·{' '}
                {yAxis.toUpperCase()} {getCandidateMetric(hoveredCandidate, yAxis).toFixed(2)} · Composite{' '}
                {hoveredCandidate.composite_score.toFixed(3)}
              </span>
            </div>
          )}

          <svg viewBox={`0 0 ${scatW} ${scatH}`} className="w-full h-auto border hf-border-subtle rounded-lg hf-card">
            {[0.25, 0.5, 0.75, 1.0].map((t) => (
              <g key={`grid-${t}`}>
                <line x1={sPadL} y1={sy(t)} x2={scatW - sPadR} y2={sy(t)} stroke="var(--chart-grid, #F1F5F9)" />
                <line x1={sx(t)} y1={sPadT} x2={sx(t)} y2={scatH - sPadB} stroke="var(--chart-grid, #F1F5F9)" />
                <text
                  x={sPadL - 8}
                  y={sy(t) + 3}
                  textAnchor="end"
                  fontSize={9.5}
                  fontFamily="IBM Plex Mono, monospace"
                  fill="var(--chart-text, #64748B)"
                >
                  {t.toFixed(2)}
                </text>
                <text
                  x={sx(t)}
                  y={scatH - 18}
                  textAnchor="middle"
                  fontSize={9.5}
                  fontFamily="IBM Plex Mono, monospace"
                  fill="var(--chart-text, #64748B)"
                >
                  {t.toFixed(2)}
                </text>
              </g>
            ))}

            <text
              x={sPadL + sPlotW / 2}
              y={scatH - 4}
              textAnchor="middle"
              fontSize={10}
              fontFamily="IBM Plex Mono, monospace"
              fill="var(--chart-text, #475569)"
            >
              {AXIS_LABELS[xAxis]}
            </text>

            {result.candidates.map((cand) => {
              const cx = sx(getCandidateMetric(cand, xAxis));
              const cy = sy(getCandidateMetric(cand, yAxis));
              const isHovered = hoveredCandidate?.compound_id === cand.compound_id;
              return (
                <circle
                  key={cand.compound_id}
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 7 : cand.pareto_optimal ? 5.5 : 4}
                  fill={cand.pareto_optimal ? '#2563EB' : '#94A3B8'}
                  fillOpacity={cand.pareto_optimal ? 0.9 : 0.65}
                  stroke={isHovered ? 'var(--chart-text-strong, #0F172A)' : 'var(--app-surface, #FFFFFF)'}
                  strokeWidth={isHovered ? 2 : 1}
                  className="cursor-pointer transition-[opacity,stroke-width] duration-150 ease-out"
                  onMouseEnter={() => setHoverCandId(cand.compound_id)}
                  onClick={() => onInspectCandidate?.(cand.compound_id)}
                />
              );
            })}
          </svg>

          <div className="flex items-center justify-between text-xs font-mono hf-text-secondary">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Pareto Optimal ({evalMetrics.pareto_front_count})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block" /> Other Candidates
              </span>
            </div>
            <span className="text-[11px] hf-text-muted">Click dot to open in Discovery</span>
          </div>
        </div>
      </div>

      {/* Upgraded Interactive Score Distribution Histograms */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <InteractiveHistogram
          title="Target Binding Score"
          bins={evalMetrics.distributions.binding}
          mean={evalMetrics.objective_stats.binding.mean}
          median={evalMetrics.objective_stats.binding.median}
          color="#2563EB"
        />
        <InteractiveHistogram
          title="Synthetic Accessibility"
          bins={evalMetrics.distributions.sa}
          mean={evalMetrics.objective_stats.sa.mean}
          median={evalMetrics.objective_stats.sa.median}
          color="#0891B2"
        />
        <InteractiveHistogram
          title="ADMET Drug-Likeness"
          bins={evalMetrics.distributions.admet}
          mean={evalMetrics.objective_stats.admet.mean}
          median={evalMetrics.objective_stats.admet.median}
          color="#059669"
        />
        <InteractiveHistogram
          title="Patent Novelty"
          bins={evalMetrics.distributions.patent}
          mean={evalMetrics.objective_stats.patent.mean}
          median={evalMetrics.objective_stats.patent.median}
          color="#D97706"
        />
      </div>

      {/* Quantile Summary Table with Visual IQR Whisker Bars */}
      <div className="hf-card border hf-border rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b hf-border flex items-center justify-between">
          <h3 className="text-sm font-semibold hf-text">Objective Score Quantiles &amp; Spread</h3>
          <span className="text-xs font-mono hf-text-muted">Min – P25 – Median – P75 – Max (0.0 to 1.0)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead className="hf-surface-2 border-b hf-border hf-text-secondary uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-4">Criterion</th>
                <th className="py-2.5 px-4">Spread (0.0 – 1.0)</th>
                <th className="py-2.5 px-4">Min</th>
                <th className="py-2.5 px-4">P25</th>
                <th className="py-2.5 px-4">Median</th>
                <th className="py-2.5 px-4">Mean</th>
                <th className="py-2.5 px-4">P75</th>
                <th className="py-2.5 px-4">Max</th>
              </tr>
            </thead>
            <tbody className="divide-y hf-border-subtle">
              {(
                [
                  ['Binding Score', evalMetrics.objective_stats.binding, '#2563EB'],
                  ['SA (Normalized)', evalMetrics.objective_stats.sa, '#0891B2'],
                  ['ADMET Score', evalMetrics.objective_stats.admet, '#059669'],
                  ['Patent Novelty', evalMetrics.objective_stats.patent, '#D97706'],
                  ['Composite Reward', evalMetrics.objective_stats.composite, '#6366F1'],
                ] as const
              ).map(([name, st, color]) => (
                <tr key={name} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 reading:hover:bg-[#F3EADA]">
                  <td className="py-3 px-4 font-sans font-semibold hf-text">{name}</td>
                  <td className="py-3 px-4 w-44">
                    <div className="relative h-3 hf-surface-3 rounded">
                      <div
                        className="absolute top-1/2 -translate-y-1/2 h-0.5 bg-slate-400"
                        style={{
                          left: `${st.min * 100}%`,
                          width: `${Math.max(1, (st.max - st.min) * 100)}%`,
                        }}
                      />
                      <div
                        className="absolute top-0.5 bottom-0.5 rounded opacity-85"
                        style={{
                          left: `${st.p25 * 100}%`,
                          width: `${Math.max(2, (st.p75 - st.p25) * 100)}%`,
                          backgroundColor: color,
                        }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-950 dark:bg-white"
                        style={{ left: `${st.median * 100}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-3 px-4 hf-text-secondary">{st.min.toFixed(3)}</td>
                  <td className="py-3 px-4 hf-text-secondary">{st.p25.toFixed(3)}</td>
                  <td className="py-3 px-4 hf-text font-semibold">{st.median.toFixed(3)}</td>
                  <td className="py-3 px-4 font-bold text-blue-700 dark:text-sky-400">{st.mean.toFixed(3)}</td>
                  <td className="py-3 px-4 hf-text-secondary">{st.p75.toFixed(3)}</td>
                  <td className="py-3 px-4 hf-text">{st.max.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface InteractiveHistogramProps {
  title: string;
  bins: HistogramBin[];
  mean: number;
  median: number;
  color: string;
}

const InteractiveHistogram: React.FC<InteractiveHistogramProps> = ({
  title,
  bins,
  mean,
  median,
  color,
}) => {
  const [hoverBin, setHoverBin] = useState<HistogramBin | null>(null);
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const total = Math.max(1, bins.reduce((a, b) => a + b.count, 0));

  return (
    <div className="hf-card border hf-border rounded-xl shadow-xs p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold hf-text">{title}</div>
          <div className="text-[11px] font-mono hf-text-muted tabular-nums mt-0.5">
            Mean {mean.toFixed(2)} · Med {median.toFixed(2)}
          </div>
        </div>
        <div className="text-[11px] font-mono hf-text-secondary tabular-nums text-right">
          {hoverBin ? `${hoverBin.bin}: ${hoverBin.count}` : `${total} mols`}
        </div>
      </div>

      <div className="flex items-end gap-1.5 h-32 pt-4 border-b hf-border">
        {bins.map((b) => {
          const pct = (b.count / maxCount) * 100;
          return (
            <div
              key={b.bin}
              className="flex-1 flex flex-col items-center justify-end h-full group cursor-crosshair"
              onMouseEnter={() => setHoverBin(b)}
              onMouseLeave={() => setHoverBin(null)}
            >
              {b.count > 0 && (
                <span className="text-[9px] font-mono tabular-nums hf-text-secondary mb-0.5">
                  {b.count}
                </span>
              )}
              <div
                className="w-full rounded-t transition-opacity group-hover:opacity-80"
                style={{
                  height: `${b.count > 0 ? Math.max(12, pct) : 3}%`,
                  backgroundColor: b.count > 0 ? color : 'var(--app-surface-3, #E2E8F0)',
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-between text-[10px] font-mono hf-text-muted tabular-nums">
        <span>0.0</span>
        <span>0.5</span>
        <span>1.0</span>
      </div>
    </div>
  );
};
