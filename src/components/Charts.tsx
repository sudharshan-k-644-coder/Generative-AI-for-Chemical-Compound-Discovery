import React, { useState } from 'react';
import { EpochTelemetry, HistogramBin } from '../types/discovery';

interface RadarProps {
  binding: number;
  sa: number;
  admet: number;
  patent: number;
}

export const RadarCalibrationChart: React.FC<RadarProps> = ({
  binding,
  sa,
  admet,
  patent,
}) => {
  const cx = 135;
  const cy = 112;
  const maxR = 72;

  const axes = [
    { label: 'BINDING', value: binding, angle: -Math.PI / 2, color: '#2563EB' },
    { label: 'SA EASE', value: sa, angle: 0, color: '#0891B2' },
    { label: 'ADMET', value: admet, angle: Math.PI / 2, color: '#059669' },
    { label: 'PATENT', value: patent, angle: Math.PI, color: '#6366F1' },
  ];

  const ringLevels = [0.25, 0.5, 0.75, 1.0];

  const polygonPoints = (scale: number) =>
    axes
      .map((ax) => {
        const r = maxR * scale;
        return `${cx + r * Math.cos(ax.angle)},${cy + r * Math.sin(ax.angle)}`;
      })
      .join(' ');

  const dataPoints = axes
    .map((ax) => {
      const r = maxR * Math.max(0.05, Math.min(1, ax.value));
      return `${cx + r * Math.cos(ax.angle)},${cy + r * Math.sin(ax.angle)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 270 230" className="w-full max-w-[270px] mx-auto" role="img" aria-label="4-objective calibration radar chart">
      <defs>
        <linearGradient id="radar-poly-fill" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2563EB" stopOpacity="0.24" />
          <stop offset="50%" stopColor="#0891B2" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#059669" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id="radar-poly-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="50%" stopColor="#0891B2" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      {ringLevels.map((lvl, idx) => (
        <polygon
          key={lvl}
          points={polygonPoints(lvl)}
          fill={idx === ringLevels.length - 1 ? 'var(--app-surface-2)' : 'none'}
          fillOpacity={idx === ringLevels.length - 1 ? 0.65 : 1}
          stroke="var(--chart-axis, #CBD5E1)"
          strokeWidth={1}
          strokeDasharray={idx < ringLevels.length - 1 ? '2 2' : undefined}
        />
      ))}

      {axes.map((ax) => (
        <line
          key={ax.label}
          x1={cx}
          y1={cy}
          x2={cx + maxR * Math.cos(ax.angle)}
          y2={cy + maxR * Math.sin(ax.angle)}
          stroke="var(--chart-axis, #CBD5E1)"
          strokeWidth={1}
        />
      ))}

      <polygon
        points={dataPoints}
        fill="url(#radar-poly-fill)"
        stroke="url(#radar-poly-stroke)"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />

      {axes.map((ax) => {
        const r = maxR * Math.max(0.05, Math.min(1, ax.value));
        const px = cx + r * Math.cos(ax.angle);
        const py = cy + r * Math.sin(ax.angle);
        const lx = cx + (maxR + 24) * Math.cos(ax.angle);
        const ly = cy + (maxR + 18) * Math.sin(ax.angle);
        return (
          <g key={`pt-${ax.label}`}>
            <circle cx={px} cy={py} r={4.5} fill={ax.color} stroke="var(--app-surface, #FFFFFF)" strokeWidth={1.5} />
            <text
              x={lx}
              y={ly + 3}
              textAnchor="middle"
              fontSize={9}
              fontFamily="IBM Plex Mono, monospace"
              fontWeight={600}
              fill={ax.color}
            >
              {ax.label}
            </text>
            <text
              x={lx}
              y={ly + 14}
              textAnchor="middle"
              fontSize={9.5}
              fontFamily="IBM Plex Mono, monospace"
              fontWeight={700}
              fill="var(--chart-text-strong, #0F172A)"
            >
              {(ax.value * 100).toFixed(0)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
};

interface TrajectoryProps {
  history: EpochTelemetry[];
}

export const OptimizationTrajectoryChart: React.FC<TrajectoryProps> = ({ history }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!history || history.length === 0) return null;

  const w = 640;
  const h = 230;
  const padL = 46;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const xPos = (i: number) =>
    history.length === 1 ? padL + plotW / 2 : padL + (i / (history.length - 1)) * plotW;
  const yPos = (v: number) => padT + (1 - Math.max(0, Math.min(1, v))) * plotH;

  const makePath = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(v).toFixed(1)}`).join(' ');

  const rewardPath = makePath(history.map((e) => e.mean_reward));
  const validPath = makePath(history.map((e) => e.validity_rate));
  const novelPath = makePath(history.map((e) => e.novelty_rate));

  const active = hoverIdx !== null ? history[hoverIdx] : history[history.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono hf-text-secondary">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-0.5 bg-blue-600 dark:bg-sky-400" />
            Mean Reward
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-0.5 border-t-2 border-dashed border-cyan-600 dark:border-cyan-400" />
            Validity
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-0.5 border-t-2 border-dashed border-emerald-600 dark:border-emerald-400" />
            Novelty
          </span>
        </div>
        <div className="tabular-nums hf-text">
          Epoch {active.epoch}: Reward {active.mean_reward.toFixed(3)} · Valid {(active.validity_rate * 100).toFixed(0)}% · Novel {(active.novelty_rate * 100).toFixed(0)}%
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto border hf-border hf-card rounded-lg"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0.25, 0.5, 0.75, 1.0].map((tick) => (
          <g key={tick}>
            <line
              x1={padL}
              y1={yPos(tick)}
              x2={w - padR}
              y2={yPos(tick)}
              stroke="var(--chart-grid, #F1F5F9)"
              strokeWidth={1}
            />
            <text
              x={padL - 8}
              y={yPos(tick) + 3}
              textAnchor="end"
              fontSize={10}
              fontFamily="IBM Plex Mono, monospace"
              fill="var(--chart-text, #64748B)"
            >
              {tick.toFixed(2)}
            </text>
          </g>
        ))}

        <path d={validPath} fill="none" stroke="#06B6D4" strokeWidth={1.8} strokeDasharray="5 3" />
        <path d={novelPath} fill="none" stroke="#10B981" strokeWidth={1.8} strokeDasharray="3 3" />
        <path d={rewardPath} fill="none" stroke="#3B82F6" strokeWidth={2.4} />

        {hoverIdx !== null && (
          <line
            x1={xPos(hoverIdx)}
            y1={padT}
            x2={xPos(hoverIdx)}
            y2={h - padB}
            stroke="var(--chart-axis, #94A3B8)"
            strokeWidth={1}
            strokeDasharray="2 2"
          />
        )}

        {history.map((ep, i) => (
          <g key={ep.epoch}>
            <circle cx={xPos(i)} cy={yPos(ep.mean_reward)} r={3.5} fill="#3B82F6" />
            <text
              x={xPos(i)}
              y={h - 10}
              textAnchor="middle"
              fontSize={10}
              fontFamily="IBM Plex Mono, monospace"
              fill="var(--chart-text, #64748B)"
            >
              E{ep.epoch}
            </text>
            <rect
              x={xPos(i) - 18}
              y={padT}
              width={36}
              height={plotH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(i)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
};

interface HistogramProps {
  title: string;
  bins: HistogramBin[];
  accentColor: string;
}

export const DistributionHistogram: React.FC<HistogramProps> = ({
  title,
  bins,
  accentColor,
}) => {
  const maxCount = Math.max(1, ...bins.map((b) => b.count));

  return (
    <div className="border hf-border hf-card rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium hf-text-secondary">{title}</span>
        <span className="text-[11px] font-mono hf-text-muted tabular-nums">0.0 – 1.0</span>
      </div>
      <div className="flex items-end gap-1 h-24">
        {bins.map((b) => {
          const pct = (b.count / maxCount) * 100;
          return (
            <div key={b.bin} className="flex-1 flex flex-col items-center justify-end h-full group relative">
              <div
                className="w-full rounded-t transition-opacity group-hover:opacity-80"
                style={{
                  height: `${Math.max(b.count > 0 ? 10 : 2, pct)}%`,
                  backgroundColor: b.count > 0 ? accentColor : 'var(--app-surface-3, #E2E8F0)',
                }}
                title={`${b.bin}: ${b.count} molecules`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between mt-1.5 text-[10px] font-mono hf-text-muted tabular-nums">
        <span>0.0</span>
        <span>0.5</span>
        <span>1.0</span>
      </div>
    </div>
  );
};
