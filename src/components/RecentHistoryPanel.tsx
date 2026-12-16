import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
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
  hasSavedWorkspaceData?: boolean;
  themeMode?: PillNavTheme;
  onRestoreDiscovery: (entry: DiscoveryHistoryEntry) => void;
  onRestoreDeepResearch: (entry: DeepResearchHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

const PAGE_SIZE = 20;

export const RecentHistoryPanel: React.FC<RecentHistoryPanelProps> = ({
  entries,
  hasSavedWorkspaceData = false,
  themeMode = 'light',
  onRestoreDiscovery,
  onRestoreDeepResearch,
  onDeleteEntry,
  onClearAll,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'discovery' | 'deep_research'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [filterKind, deferredSearchTerm]);

  const counts = useMemo(() => {
    let discovery = 0;
    let deepResearch = 0;
    for (const item of entries) {
      if (item.kind === 'discovery') discovery += 1;
      else deepResearch += 1;
    }
    return { all: entries.length, discovery, deepResearch };
  }, [entries]);

  const filterItems: PillNavItem[] = useMemo(
    () => [
      { id: 'all', label: `All (${counts.all})` },
      { id: 'discovery', label: `Discovery (${counts.discovery})` },
      { id: 'deep_research', label: `Deep Research (${counts.deepResearch})` },
    ],
    [counts]
  );

  // Pre-compute lowercase search index only when entries change so typing stays instant with many items
  const indexedEntries = useMemo(
    () =>
      entries.map((entry) => ({
        entry,
        searchBlob:
          entry.kind === 'discovery'
            ? `${entry.targetName} ${entry.targetId} ${entry.chemblId} ${entry.topCompoundId}`.toLowerCase()
            : `${entry.query} ${entry.targetName} ${entry.fullOutput.slice(0, 2000)}`.toLowerCase(),
      })),
    [entries]
  );

  const filtered = useMemo(() => {
    const q = deferredSearchTerm.trim().toLowerCase();
    const out: ResearchHistoryEntry[] = [];
    for (const item of indexedEntries) {
      if (filterKind !== 'all' && item.entry.kind !== filterKind) continue;
      if (q && !item.searchBlob.includes(q)) continue;
      out.push(item.entry);
    }
    return out;
  }, [indexedEntries, filterKind, deferredSearchTerm]);

  const visibleEntries = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit]);
  const remainingCount = Math.max(0, filtered.length - visibleEntries.length);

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
      <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold hf-text">Recent Research History</h1>
            <p className="text-xs hf-text-muted mt-0.5">
              Your discovery runs and Deep Research sessions stored privately in this browser&apos;s localStorage.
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
                maxLength={120}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter saved runs..."
                className="pl-8 pr-3 py-1.5 text-xs hf-surface-2 hf-text border hf-border rounded-lg focus:outline-none focus:border-cyan-500"
              />
            </div>

            {(entries.length > 0 || hasSavedWorkspaceData) && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg hover:opacity-90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear my data
              </button>
            )}
          </div>
        </div>

        {confirmClearOpen && (
          <div
            role="alertdialog"
            aria-label="Confirm clearing saved browser data"
            className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/45 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-xs text-rose-950 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Confirm clearing all saved local data?</div>
                <p className="opacity-85 mt-0.5">
                  This permanently deletes your {entries.length} saved run{entries.length === 1 ? '' : 's'}, custom CSV inputs, and saved preferences from this browser.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-3 py-1.5 text-xs font-medium hf-card border hf-border hf-text rounded-lg hover:opacity-85 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClearOpen(false);
                  onClearAll();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                Yes, Clear My Data
              </button>
            </div>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="hf-card border hf-border rounded-xl shadow-xs p-12 text-center space-y-2">
          <Clock className="w-6 h-6 hf-text-muted mx-auto" />
          <div className="text-sm font-medium hf-text">
            {entries.length === 0 ? 'No saved runs yet' : 'No matching research history'}
          </div>
          <p className="text-xs hf-text-muted">
            {entries.length === 0
              ? 'Your workspace starts empty. Run a compound discovery optimization or Deep Research query to save it here in your browser.'
              : 'Try adjusting your search text or category filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleEntries.map((entry) => {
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:opacity-85 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadCsv(entry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:opacity-85 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="p-1.5 border hf-border rounded-lg hf-text-muted hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Open Session
                    </button>
                    {entry.fullOutput && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                        className="px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:opacity-85 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isExpanded ? 'Hide Report' : 'Preview Report'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="p-1.5 border hf-border rounded-lg hf-text-muted hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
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

          {remainingCount > 0 && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                className="px-4 py-2 text-xs font-semibold hf-card border hf-border hf-text rounded-lg hover:opacity-85 cursor-pointer"
              >
                Show {Math.min(PAGE_SIZE, remainingCount)} More ({remainingCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
