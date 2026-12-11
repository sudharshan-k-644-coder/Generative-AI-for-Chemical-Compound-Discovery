import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Clock,
  Download,
  FileText,
  FlaskConical,
  Search,
  Trash2,
} from 'lucide-react';
import {
  DeepResearchHistoryEntry,
  DiscoveryHistoryEntry,
  ResearchHistoryEntry,
} from '../types/discovery';
import { exportDiscoveryPdf } from '../utils/pdfExporter';
import { PillNav, PillNavItem, PillNavTheme } from './PillNav';
import { MarkdownReport } from './MarkdownReport';

interface RecentHistoryPanelProps {
  entries: ResearchHistoryEntry[];
  themeMode?: PillNavTheme;
  onRestoreDiscovery: (entry: DiscoveryHistoryEntry) => void;
  onRestoreDeepResearch: (entry: DeepResearchHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

export const RecentHistoryPanel: React.FC<RecentHistoryPanelProps> = ({
  entries,
  themeMode = 'light',
  onRestoreDiscovery,
  onRestoreDeepResearch,
  onDeleteEntry,
  onClearAll,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'discovery' | 'deep_research'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filterItems: PillNavItem[] = useMemo(
    () => [
      { id: 'all', label: `All (${entries.length})` },
      { id: 'discovery', label: 'Discovery Runs' },
      { id: 'deep_research', label: 'Deep Research' },
    ],
    [entries.length]
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entries.filter((item) => {
      if (filterKind !== 'all' && item.kind !== filterKind) return false;
      if (!q) return true;
      if (item.kind === 'discovery') {
        return (
          item.targetName.toLowerCase().includes(q) ||
          item.targetId.toLowerCase().includes(q) ||
          item.chemblId.toLowerCase().includes(q) ||
          item.topCompoundId.toLowerCase().includes(q)
        );
      }
      return (
        item.query.toLowerCase().includes(q) ||
        item.targetName.toLowerCase().includes(q) ||
        item.fullOutput.toLowerCase().includes(q)
      );
    });
  }, [entries, filterKind, searchTerm]);

  const downloadCsv = (entry: DiscoveryHistoryEntry) => {
    const blob = new Blob([entry.result.exports.csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compound_discovery_${entry.targetId.toLowerCase()}_candidates.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="hf-card border hf-border rounded-xl shadow-xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold hf-text">Recent Research History</h1>
          <p className="text-xs hf-text-muted mt-0.5">
            All past multi-objective molecular discovery runs and autonomous Deep Research sessions saved in this browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <PillNav
            items={filterItems}
            activeIndex={filterItems.findIndex((item) => item.id === filterKind)}
            onItemClick={(item) => {
              if (item.id) setFilterKind(item.id as 'all' | 'discovery' | 'deep_research');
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
            ariaLabel="History entry filter"
          />

          <div className="relative">
            <Search className="w-3.5 h-3.5 hf-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter past research..."
              className="pl-8 pr-3 py-1.5 text-xs hf-surface-2 hf-text border hf-border rounded-lg focus:outline-none focus:border-cyan-500"
            />
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hover:text-rose-600 hover:border-rose-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="hf-card border hf-border rounded-xl shadow-xs p-12 text-center space-y-2">
          <Clock className="w-6 h-6 hf-text-muted mx-auto" />
          <div className="text-sm font-medium hf-text">No matching research history</div>
          <p className="text-xs hf-text-muted">
            Run a molecular discovery optimization or launch a Deep Research query to record it here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const formattedDate = new Date(entry.createdAt).toLocaleString();
            if (entry.kind === 'discovery') {
              return (
                <div
                  key={entry.id}
                  className="hf-card border hf-border rounded-xl shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono hf-text-muted">
                      <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-sky-400 font-semibold">
                        <FlaskConical className="w-3.5 h-3.5" />
                        Discovery Run
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formattedDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.chemblId}</span>
                      <span aria-hidden="true">·</span>
                      <span>PDB {entry.pdbId}</span>
                    </div>
                    <h2 className="text-sm font-semibold hf-text truncate">{entry.targetName}</h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums hf-text-secondary">
                      <span>
                        Top Hit: <strong className="hf-text">{entry.topCompoundId}</strong> ({entry.topScore.toFixed(3)})
                      </span>
                      <span>Candidates: {entry.candidateCount}</span>
                      <span>
                        Weights: B {entry.weights.binding.toFixed(2)} / SA {entry.weights.sa.toFixed(2)} / ADMET{' '}
                        {entry.weights.admet.toFixed(2)} / Pat {entry.weights.patent.toFixed(2)}
                      </span>
                      <span>
                        RL: {entry.epochs} epochs × {entry.batchSize} batch
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreDiscovery(entry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Load Run
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportDiscoveryPdf({
                          result: entry.result,
                          selectedCandidate: entry.result.candidates[0] || null,
                          weights: entry.weights,
                          epochs: entry.epochs,
                          batchSize: entry.batchSize,
                          temperature: entry.temperature,
                          filterLabel: 'All Candidates',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:opacity-85 transition-colors whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadCsv(entry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:opacity-85 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="p-1.5 border hf-border rounded-lg hf-text-muted hover:text-rose-600 hover:border-rose-300 transition-colors"
                      title="Delete entry"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            }

            const isExpanded = expandedId === entry.id;
            return (
              <div key={entry.id} className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono hf-text-muted">
                      <span className="inline-flex items-center gap-1.5 text-cyan-700 dark:text-cyan-400 font-semibold">
                        <Search className="w-3.5 h-3.5" />
                        Deep Research
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formattedDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>Target: {entry.targetName}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          entry.status === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : entry.status === 'failed'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-blue-700 dark:text-sky-400'
                        }
                      >
                        Status: {entry.status}
                      </span>
                    </div>
                    <p className="text-sm font-medium hf-text line-clamp-2">{entry.query}</p>
                    <div className="text-xs font-mono hf-text-muted">
                      {entry.citations.length} cited source{entry.citations.length === 1 ? '' : 's'}
                      {entry.errorMsg ? ` · Error: ${entry.errorMsg}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreDeepResearch(entry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Open Session
                    </button>
                    {entry.fullOutput && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                        className="px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:opacity-85 transition-colors whitespace-nowrap shrink-0"
                      >
                        {isExpanded ? 'Hide Report' : 'Preview Report'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="p-1.5 border hf-border rounded-lg hf-text-muted hover:text-rose-600 hover:border-rose-300 transition-colors"
                      title="Delete entry"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && entry.fullOutput && (
                  <div className="border-t hf-border-subtle pt-4 max-h-96 overflow-y-auto">
                    <MarkdownReport content={entry.fullOutput} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
