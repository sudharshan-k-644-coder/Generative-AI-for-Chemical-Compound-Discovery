import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Info, ShieldOff } from 'lucide-react';
import { DiscoveryRunResponse } from '../types/discovery';
import { MoleculeSvg } from './MoleculeSvg';

interface ValidationViewProps {
  result: DiscoveryRunResponse;
}

export const ValidationView: React.FC<ValidationViewProps> = ({ result }) => {
  const poses = result.docking.docked_poses;
  const routes = result.retrosynthesis.routes;

  const [selectedId, setSelectedId] = useState<string>(
    poses[0]?.compound_id || routes[0]?.compound_id || ''
  );

  useEffect(() => {
    setSelectedId(poses[0]?.compound_id || routes[0]?.compound_id || '');
  }, [result, poses, routes]);

  const activePose = useMemo(
    () => poses.find((p) => p.compound_id === selectedId) || poses[0] || null,
    [poses, selectedId]
  );

  const activeRoute = useMemo(
    () => routes.find((r) => r.compound_id === selectedId) || routes[0] || null,
    [routes, selectedId]
  );

  const activeCandidate = useMemo(
    () => result.candidates.find((c) => c.compound_id === (activePose?.compound_id || selectedId)) || null,
    [result.candidates, activePose, selectedId]
  );

  const bestDg = poses.length > 0 ? Math.min(...poses.map((p) => p.docking_affinity_kcal_mol)) : 0;
  const meanLe =
    poses.length > 0
      ? poses.reduce((acc, p) => acc + p.ligand_efficiency, 0) / poses.length
      : 0;
  const validRoutes = routes.filter((r) => !r.blocked_by_safety);
  const avgSteps =
    validRoutes.length > 0
      ? validRoutes.reduce((acc, r) => acc + (r.step_count || 0), 0) / validRoutes.length
      : 0;
  const avgFeasibility =
    validRoutes.length > 0
      ? validRoutes.reduce((acc, r) => acc + (r.route_feasibility_score || 0), 0) / validRoutes.length
      : 0;

  const energyTerms = activePose
    ? [
        {
          label: 'Hydrogen Bonding',
          value: activePose.energy_breakdown.hbond_kcal,
          color: '#2563EB',
          note: 'Stabilizing polar hinge/pocket H-bonds',
        },
        {
          label: 'Hydrophobic Burial',
          value: activePose.energy_breakdown.hydrophobic_kcal,
          color: '#0891B2',
          note: 'Lipophilic subpocket complementarity',
        },
        {
          label: 'π–π / Cation–π Stacking',
          value: activePose.energy_breakdown.pi_stacking_kcal,
          color: '#059669',
          note: 'Aromatic ring & gatekeeper interactions',
        },
        {
          label: 'Torsional Entropy Penalty',
          value: activePose.energy_breakdown.torsional_penalty_kcal,
          color: '#D97706',
          note: 'Conformational freezing loss upon binding',
        },
        {
          label: 'Desolvation Cost',
          value: activePose.energy_breakdown.desolvation_kcal,
          color: '#DC2626',
          note: 'Polar group desolvation penalty',
        },
      ]
    : [];

  const maxAbsEnergy = Math.max(
    2.5,
    ...energyTerms.map((t) => Math.abs(t.value))
  );

  return (
    <div className="space-y-6">
      <section className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-1">
        <div className="text-xs font-mono text-blue-700 dark:text-cyan-400 reading:text-amber-800">
          Validation Workbench · {result.target.target_id} (PDB {result.docking.receptor_pdb})
        </div>
        <h2 className="text-lg sm:text-xl font-display font-bold hf-text">
          Docking Simulations &amp; Retrosynthetic Analysis
        </h2>
        <p className="text-xs sm:text-sm hf-text-secondary max-w-3xl">
          Verify top generated compounds in two ways: protein-ligand docking estimates how tightly a candidate fits inside the binding pocket, and retrosynthetic planning breaks each molecule into practical lab reaction steps and starting materials.
        </p>
      </section>

      {/* Top Validation KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
            Best Docking Affinity
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-2xl font-mono font-bold tabular-nums kpi-value text-blue-700 dark:text-sky-400">
              {bestDg.toFixed(2)}
            </span>
            <span className="text-xs font-mono hf-text-muted ml-1.5">kcal/mol</span>
          </div>
          <div className="mt-1 text-xs font-mono hf-text-muted">
            Receptor PDB {result.docking.receptor_pdb}
          </div>
        </div>

        <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
            Mean Ligand Efficiency
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-2xl font-mono font-bold tabular-nums kpi-value hf-text">
              {meanLe.toFixed(3)}
            </span>
            <span className="text-xs font-mono hf-text-muted ml-1.5">kcal/HA</span>
          </div>
          <div className="mt-1 text-xs font-mono text-emerald-700 dark:text-emerald-400">
            {meanLe >= 0.3 ? 'Target >= 0.30 met' : 'Moderate efficiency'}
          </div>
        </div>

        <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
            Avg. Synthesis Length
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-2xl font-mono font-bold tabular-nums kpi-value hf-text">
              {avgSteps.toFixed(1)}
            </span>
            <span className="text-xs font-mono hf-text-muted ml-1.5">steps</span>
          </div>
          <div className="mt-1 text-xs font-mono hf-text-muted">
            {validRoutes.length} feasible routes analyzed
          </div>
        </div>

        <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
            Mean Route Feasibility
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-2xl font-mono font-bold tabular-nums kpi-value text-emerald-700 dark:text-emerald-400">
              {(avgFeasibility * 100).toFixed(0)}
            </span>
            <span className="text-xs font-mono hf-text-muted ml-1.5">%</span>
          </div>
          <div className="mt-1 text-xs font-mono hf-text-muted">
            Commercial precursors checked
          </div>
        </div>
      </div>

      {/* Compact Engine Mode & Fallback Disclosure */}
      {(result.docking.is_fallback || result.retrosynthesis.is_fallback) && (
        <div className="bg-amber-50/80 dark:bg-amber-950/30 reading:bg-[#F3E6CE] border border-amber-200 dark:border-amber-800/70 reading:border-[#D9C49E] rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200 reading:text-[#4A371E]">
          <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold">
              Surrogate Validation Mode: {result.docking.engine_mode} · {result.retrosynthesis.engine_mode}
            </div>
            <p className="opacity-90 leading-relaxed">
              {result.docking.fallback_limitation} {result.retrosynthesis.fallback_limitation}
            </p>
          </div>
        </div>
      )}

      {/* Master-Detail Split Console */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left: Ranked Validated Candidates Selector */}
        <aside className="w-full lg:w-[330px] shrink-0 hf-card border hf-border rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 py-3.5 border-b hf-border hf-surface-2">
            <h2 className="text-sm font-semibold hf-text">Top Validated Candidates</h2>
            <p className="text-xs hf-text-muted mt-0.5">
              Select a candidate to inspect docking energetics and synthesis route.
            </p>
          </div>
          <div className="divide-y hf-border-subtle max-h-[680px] overflow-y-auto">
            {poses.map((pose, idx) => {
              const route = routes.find((r) => r.compound_id === pose.compound_id);
              const isSelected = activePose?.compound_id === pose.compound_id;
              const strengthPct = Math.min(100, Math.max(12, ((Math.abs(pose.docking_affinity_kcal_mol) - 4) / 8.5) * 100));

              return (
                <button
                  key={pose.compound_id}
                  type="button"
                  onClick={() => setSelectedId(pose.compound_id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors space-y-2 ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-sky-950/50 reading:bg-[#EFE2CB]'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 reading:hover:bg-[#F3EADA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold hf-text">
                      #{idx + 1} · {pose.compound_id}
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-blue-700 dark:text-sky-400">
                      {pose.docking_affinity_kcal_mol.toFixed(2)} kcal/mol
                    </span>
                  </div>

                  <div className="w-full h-1.5 hf-surface-3 rounded overflow-hidden">
                    <div
                      className="h-full bg-blue-600 dark:bg-cyan-500 rounded"
                      style={{ width: `${strengthPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono hf-text-muted tabular-nums">
                    <span>LE {pose.ligand_efficiency.toFixed(3)} · {pose.pose_confidence}</span>
                    <span>
                      {route?.blocked_by_safety
                        ? 'Safety Blocked'
                        : `${route?.step_count || 0} steps · ${route?.overall_yield_pct || 0}% yield`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Detailed Docking & Retrosynthesis Visual Inspector */}
        <div className="flex-1 min-w-0 space-y-6 w-full">
          {activePose && (
            <>
              {/* Candidate Structure + Core Docking Metrics */}
              <div className="hf-card border hf-border rounded-xl shadow-xs p-5 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
                <div className="xl:col-span-5 flex flex-col items-center justify-center border hf-border rounded-lg p-3 hf-surface-2">
                  <MoleculeSvg smiles={activePose.smiles} width={300} height={170} />
                  <code className="mt-2 pt-2 border-t hf-border-subtle w-full text-center text-[11px] font-mono hf-text-secondary truncate">
                    {activePose.smiles}
                  </code>
                </div>

                <div className="xl:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono hf-text-muted">
                        Receptor PDB {activePose.pdb_id} · {activeCandidate?.scaffold_name || 'Candidate Pose'}
                      </div>
                      <h3 className="text-lg font-semibold hf-text mt-0.5">
                        {activePose.compound_id} Validation Profile
                      </h3>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        activePose.pose_confidence === 'High'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : activePose.pose_confidence === 'Moderate'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {activePose.pose_confidence === 'High'
                        ? 'High Confidence Pose'
                        : activePose.pose_confidence === 'Moderate'
                        ? 'Moderate Confidence'
                        : 'Low Confidence'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                    <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                      <div className="text-[10px] uppercase hf-text-muted">Docking ΔG</div>
                      <div className="text-lg font-bold text-blue-700 dark:text-sky-400 mt-0.5">
                        {activePose.docking_affinity_kcal_mol.toFixed(2)}
                      </div>
                      <div className="text-[10px] hf-text-muted">kcal/mol</div>
                    </div>
                    <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                      <div className="text-[10px] uppercase hf-text-muted">Ligand Eff.</div>
                      <div className="text-lg font-bold hf-text mt-0.5">
                        {activePose.ligand_efficiency.toFixed(3)}
                      </div>
                      <div className="text-[10px] hf-text-muted">kcal / heavy atom</div>
                    </div>
                    <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                      <div className="text-[10px] uppercase hf-text-muted">Pose RMSD</div>
                      <div className="text-lg font-bold hf-text mt-0.5">
                        {activePose.pose_rmsd_a.toFixed(2)} Å
                      </div>
                      <div className="text-[10px] hf-text-muted">conformational</div>
                    </div>
                    <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                      <div className="text-[10px] uppercase hf-text-muted">Predicted pIC50</div>
                      <div className="text-lg font-bold hf-text mt-0.5">
                        {activeCandidate ? activeCandidate.binding.predicted_pic50.toFixed(2) : '—'}
                      </div>
                      <div className="text-[10px] hf-text-muted">
                        Kd {activeCandidate ? `${activeCandidate.binding.predicted_kd_nm} nM` : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Docking Energy Decomposition + Pocket Interactions */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-4">
                  <div className="flex items-center justify-between border-b hf-border-subtle pb-3">
                    <div>
                      <h4 className="text-sm font-semibold hf-text">Binding Free Energy Decomposition</h4>
                      <p className="text-xs hf-text-muted">
                        Favorable interactions (negative) vs. entropic &amp; desolvation costs (positive)
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums text-blue-700 dark:text-sky-400">
                      Net {activePose.docking_affinity_kcal_mol.toFixed(2)} kcal/mol
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    {energyTerms.map((term) => {
                      const isNeg = term.value < 0;
                      const pct = Math.min(100, (Math.abs(term.value) / maxAbsEnergy) * 100);
                      return (
                        <div key={term.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium hf-text">{term.label}</span>
                            <span
                              className="font-mono font-semibold tabular-nums"
                              style={{ color: term.color }}
                            >
                              {term.value > 0 ? `+${term.value.toFixed(2)}` : term.value.toFixed(2)} kcal/mol
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-0.5 items-center h-3 hf-surface-3 rounded overflow-hidden">
                            <div className="flex justify-end h-full pr-0.5 border-r hf-border">
                              {isNeg && (
                                <div
                                  className="h-full rounded-l"
                                  style={{ width: `${pct}%`, backgroundColor: term.color }}
                                />
                              )}
                            </div>
                            <div className="flex justify-start h-full pl-0.5">
                              {!isNeg && (
                                <div
                                  className="h-full rounded-r"
                                  style={{ width: `${pct}%`, backgroundColor: term.color }}
                                />
                              )}
                            </div>
                          </div>
                          <div className="text-[11px] hf-text-muted">{term.note}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-4">
                  <div className="border-b hf-border-subtle pb-3">
                    <h4 className="text-sm font-semibold hf-text">
                      Binding Pocket Residue Contacts ({result.target.pdb_id})
                    </h4>
                    <p className="text-xs hf-text-muted">
                      Key non-covalent interactions mapped to target active-site residues
                    </p>
                  </div>

                  {activePose.pocket_contacts.length === 0 ? (
                    <p className="text-xs hf-text-muted py-6 text-center">
                      No specific residue contacts flagged for this pose.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activePose.pocket_contacts.map((contact, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 hf-surface-2 border hf-border rounded-lg flex items-center justify-between gap-4"
                        >
                          <div className="space-y-0.5">
                            <div className="text-xs font-semibold hf-text">{contact.residue}</div>
                            <div className="text-xs hf-text-secondary">{contact.interaction}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-mono font-bold tabular-nums text-blue-700 dark:text-sky-400">
                              {contact.distance_a}
                            </div>
                            <div className="text-[10px] font-mono hf-text-muted">distance</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t hf-border-subtle">
                    <div className="text-[11px] font-mono uppercase hf-text-muted mb-1.5">
                      Target Active Site Architecture
                    </div>
                    <div className="text-xs hf-text-secondary leading-relaxed">
                      {result.target.pocket_residues.join(' · ')}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Visual Retrosynthetic Synthesis Route */}
          {activeRoute && (
            <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b hf-border-subtle pb-3">
                <div>
                  <h4 className="text-base font-semibold hf-text">
                    Retrosynthetic Route Plan — {activeRoute.compound_id}
                  </h4>
                  <p className="text-xs hf-text-muted mt-0.5">{result.retrosynthesis.engine_mode}</p>
                </div>

                {!activeRoute.blocked_by_safety ? (
                  <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
                    <div>
                      <span className="hf-text-muted">Steps: </span>
                      <strong className="hf-text">{activeRoute.step_count}</strong>
                    </div>
                    <div>
                      <span className="hf-text-muted">Overall Yield: </span>
                      <strong className="hf-text">{activeRoute.overall_yield_pct}%</strong>
                    </div>
                    <div className="text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Feasibility {((activeRoute.route_feasibility_score || 0) * 100).toFixed(0)}%
                    </div>
                  </div>
                ) : (
                  <span className="text-xs font-mono font-semibold text-rose-700 dark:text-rose-400 inline-flex items-center gap-1.5">
                    <ShieldOff className="w-4 h-4" />
                    Blocked by Safety Filter
                  </span>
                )}
              </div>

              {activeRoute.blocked_by_safety ? (
                <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-900 dark:text-rose-200">
                  {activeRoute.safety_reason}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {activeRoute.steps.map((st, idx) => (
                    <div
                      key={st.step}
                      className="relative p-4 hf-surface-2 border hf-border rounded-lg flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono font-semibold uppercase text-blue-700 dark:text-sky-400">
                            Step {st.step} of {activeRoute.steps.length}
                          </span>
                          <span className="text-xs font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                            ~{st.estimated_yield_pct}% yield
                          </span>
                        </div>
                        <div className="text-sm font-semibold hf-text">{st.reaction}</div>
                        <div className="text-xs hf-text-secondary">
                          Disconnection: <span className="font-mono hf-text">{st.disconnection}</span>
                        </div>
                        <div className="text-xs hf-text-secondary leading-relaxed">
                          Reagents: {st.conditions}
                        </div>
                      </div>

                      <div className="pt-2.5 border-t hf-border space-y-1.5">
                        <div className="text-[10px] font-mono uppercase hf-text-muted">Building Blocks</div>
                        <div className="text-xs hf-text font-medium">
                          {st.precursors.join(' + ')}
                        </div>
                        <div className="w-full h-1.5 hf-surface-3 rounded overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 dark:bg-emerald-500"
                            style={{ width: `${st.estimated_yield_pct}%` }}
                          />
                        </div>
                      </div>

                      {idx < activeRoute.steps.length - 1 && (
                        <div className="hidden xl:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-5 h-5 hf-card border hf-border rounded-full items-center justify-center hf-text-muted">
                          <ArrowRight className="w-3 h-3" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
