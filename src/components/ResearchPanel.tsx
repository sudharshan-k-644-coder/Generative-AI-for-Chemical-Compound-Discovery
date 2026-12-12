import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Globe,
  ExternalLink,
  Loader2,
  Scale,
  Search,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import {
  CandidateMolecule,
  DeepResearchHistoryEntry,
  DiscoveryRunResponse,
  ResearchImageItem,
  ResearchPollResponse,
  ResearchTimelineStep,
} from '../types/discovery';
import { MarkdownReport } from './MarkdownReport';
import { PillNav, PillNavItem, PillNavTheme } from './PillNav';

type PresetKind = 'overview' | 'target' | 'patent' | 'synthesis' | 'custom';
type SearchMode = 'fast' | 'deep';

interface ResearchPanelProps {
  targetName: string;
  targetChemblId: string;
  targetPdbId: string;
  selectedCandidate: CandidateMolecule | null;
  discoveryResult?: DiscoveryRunResponse | null;
  restoredEntry?: DeepResearchHistoryEntry | null;
  themeMode?: PillNavTheme;
  onSaveHistory?: (entry: DeepResearchHistoryEntry) => void;
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function buildPresetPrompt(
  preset: Exclude<PresetKind, 'custom'>,
  targetName: string,
  targetChemblId: string,
  targetPdbId: string,
  selectedCandidate: CandidateMolecule | null
): string {
  const candSummary = selectedCandidate
    ? `Candidate ${selectedCandidate.compound_id} (${selectedCandidate.scaffold_name || 'De Novo'}, SMILES: ${selectedCandidate.smiles}, predicted pIC50 ${selectedCandidate.binding.predicted_pic50.toFixed(2)}, SA score ${selectedCandidate.sa.sa_score.toFixed(1)}/10, ADMET ${selectedCandidate.admet.admet_score.toFixed(2)}, nearest patent ${selectedCandidate.patent.nearest_patent_compound} ${selectedCandidate.patent.nearest_patent_number})`
    : '';

  if (preset === 'target') {
    return `Explain the biology and binding pocket of ${targetName} (${targetChemblId}, PDB ${targetPdbId}) in simple English. Cover key active-site amino acids, known resistance mutations, FDA-approved or clinical inhibitors, and safety/hERG risks.${candSummary ? ` Also assess how ${candSummary} fits these target requirements.` : ''}`;
  }

  if (preset === 'patent') {
    const nearest = selectedCandidate?.patent.nearest_patent_compound || 'Erlotinib / Gefitinib';
    const patNum = selectedCandidate?.patent.nearest_patent_number || 'US5747498A';
    return `Analyze the patent landscape and freedom-to-operate for ${targetName} (${targetChemblId}) small-molecule inhibitors in plain English. Compare ${nearest} (${patNum}) and related clinical drug patents against alternative hinge-binding scaffolds, and include a clear comparison table of patent status and novelty risks.${candSummary ? ` Reference compound: ${candSummary}.` : ''}`;
  }

  if (preset === 'synthesis') {
    const scaffold = selectedCandidate?.scaffold_name || 'heteroaryl aminopyrimidine';
    return `Explain practical laboratory synthesis routes and retrosynthetic building blocks for ${scaffold} inhibitors targeting ${targetName} (${targetChemblId}) in plain English. Compare common reactions (Suzuki-Miyaura, Buchwald-Hartwig, amide coupling, SNAr), typical yields, reagent safety, and scale-up bottlenecks in a clean table.${candSummary ? ` Target structure context: ${candSummary}.` : ''}`;
  }

  return `Give a clear, plain-English research briefing for ${targetName} (${targetChemblId}, PDB ${targetPdbId}) covering all four pillars: (1) Target protein binding and pocket interactions, (2) Synthetic accessibility and lab route options, (3) ADMET safety benefits vs. toxicity risks, and (4) Patent landscape novelty.${candSummary ? ` Evaluate in context of ${candSummary}.` : ''}`;
}

export const ResearchPanel: React.FC<ResearchPanelProps> = ({
  targetName,
  targetChemblId,
  targetPdbId,
  selectedCandidate,
  discoveryResult,
  restoredEntry,
  themeMode = 'light',
  onSaveHistory,
}) => {
  const [activePreset, setActivePreset] = useState<PresetKind>('overview');
  const [searchMode, setSearchMode] = useState<SearchMode>('fast');
  const [query, setQuery] = useState(() =>
    buildPresetPrompt('overview', targetName, targetChemblId, targetPdbId, selectedCandidate)
  );

  const [isRunning, setIsRunning] = useState(false);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('idle');
  const [timeline, setTimeline] = useState<ResearchTimelineStep[]>([]);
  const [fullOutput, setFullOutput] = useState<string>('');
  const [citations, setCitations] = useState<Array<{ title: string; url: string }>>([]);
  const [images, setImages] = useState<ResearchImageItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRunTokenRef = useRef<number>(0);

  const cancelOngoingRequest = useCallback(() => {
    activeRunTokenRef.current += 1;
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelOngoingRequest();
    };
  }, [cancelOngoingRequest]);

  // Keep preset prompts synced when the user switches target or candidate in Discovery
  useEffect(() => {
    if (activePreset !== 'custom' && !isRunning) {
      setQuery(buildPresetPrompt(activePreset, targetName, targetChemblId, targetPdbId, selectedCandidate));
    }
  }, [activePreset, targetName, targetChemblId, targetPdbId, selectedCandidate, isRunning]);

  useEffect(() => {
    if (!restoredEntry) return;
    cancelOngoingRequest();
    setIsRunning(false);
    setActivePreset('custom');
    setSearchMode(restoredEntry.mode === 'deep' ? 'deep' : 'fast');
    setQuery(restoredEntry.query);
    setStatus(restoredEntry.status);
    setInteractionId(restoredEntry.interactionId);
    setTimeline(restoredEntry.timeline);
    setFullOutput(restoredEntry.fullOutput);
    setCitations(restoredEntry.citations);
    setImages(restoredEntry.images || []);
    setErrorMsg(restoredEntry.errorMsg);
  }, [restoredEntry, cancelOngoingRequest]);

  const persistSnapshot = useCallback(
    (
      histId: string,
      q: string,
      mode: SearchMode,
      st: string,
      intId: string | null,
      tl: ResearchTimelineStep[],
      out: string,
      cits: Array<{ title: string; url: string }>,
      imgs: ResearchImageItem[],
      err: string | null
    ) => {
      if (!onSaveHistory) return;
      onSaveHistory({
        id: histId,
        kind: 'deep_research',
        createdAt: new Date().toISOString(),
        query: q,
        targetName,
        mode,
        status: st,
        interactionId: intId,
        timeline: tl,
        fullOutput: out,
        citations: cits,
        images: imgs,
        errorMsg: err,
      });
    },
    [onSaveHistory, targetName]
  );

  const pollInteraction = useCallback(
    async (
      id: string,
      histId: string,
      currentQuery: string,
      runToken: number,
      prevSnapshot: {
        timeline: ResearchTimelineStep[];
        fullOutput: string;
        citations: Array<{ title: string; url: string }>;
        images: ResearchImageItem[];
      }
    ) => {
      if (runToken !== activeRunTokenRef.current) return;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch(`/api/research/${encodeURIComponent(id)}`, {
          signal: controller.signal,
        });
        if (runToken !== activeRunTokenRef.current) return;

        const rawText = await res.text();
        let data: (ResearchPollResponse & { error?: string }) | null = null;
        try {
          data = JSON.parse(rawText) as ResearchPollResponse & { error?: string };
        } catch {
          data = null;
        }
        if (!res.ok || !data) {
          const msg =
            data?.error ||
            `Research status check failed (HTTP ${res.status}). Check your GEMINI_API_KEY configuration and redeploy.`;
          setErrorMsg(msg);
          setIsRunning(false);
          setStatus('failed');
          persistSnapshot(
            histId,
            currentQuery,
            'deep',
            'failed',
            id,
            prevSnapshot.timeline,
            prevSnapshot.fullOutput,
            prevSnapshot.citations,
            prevSnapshot.images,
            msg
          );
          return;
        }

        const nextStatus = data.status || 'in_progress';
        const nextTimeline = data.timeline || [];
        const nextOut = data.fullOutput || prevSnapshot.fullOutput;
        const nextCits = data.citations && data.citations.length > 0 ? data.citations : prevSnapshot.citations;
        const nextImages = data.images && data.images.length > 0 ? data.images : prevSnapshot.images;

        setStatus(nextStatus);
        setTimeline(nextTimeline);
        if (nextOut) setFullOutput(nextOut);
        if (nextCits.length > 0) setCitations(nextCits);
        if (nextImages.length > 0) setImages(nextImages);

        if (nextStatus === 'completed') {
          setIsRunning(false);
          persistSnapshot(histId, currentQuery, 'deep', 'completed', id, nextTimeline, nextOut, nextCits, nextImages, null);
        } else if (nextStatus === 'failed') {
          const msg = typeof data.error === 'string' ? data.error : 'Deep Research interaction failed.';
          setErrorMsg(msg);
          setIsRunning(false);
          persistSnapshot(histId, currentQuery, 'deep', 'failed', id, nextTimeline, nextOut, nextCits, nextImages, msg);
        } else {
          persistSnapshot(histId, currentQuery, 'deep', nextStatus, id, nextTimeline, nextOut, nextCits, nextImages, null);
          pollTimerRef.current = window.setTimeout(
            () =>
              pollInteraction(id, histId, currentQuery, runToken, {
                timeline: nextTimeline,
                fullOutput: nextOut,
                citations: nextCits,
                images: nextImages,
              }),
            2800
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (runToken !== activeRunTokenRef.current) return;
        const msg = err instanceof Error ? err.message : 'Network error polling Deep Research.';
        setErrorMsg(msg);
        setIsRunning(false);
        setStatus('failed');
        persistSnapshot(
          histId,
          currentQuery,
          'deep',
          'failed',
          id,
          prevSnapshot.timeline,
          prevSnapshot.fullOutput,
          prevSnapshot.citations,
          prevSnapshot.images,
          msg
        );
      }
    },
    [persistSnapshot]
  );

  const runSearch = useCallback(
    async (promptToRun?: string, modeOverride?: SearchMode) => {
      const trimmed = (promptToRun ?? query).trim();
      const activeMode = modeOverride ?? searchMode;
      if (!trimmed) return;

      cancelOngoingRequest();
      const runToken = activeRunTokenRef.current;
      const histId = `dr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsRunning(true);
      setErrorMsg(null);
      setStatus(activeMode === 'fast' ? 'searching' : 'starting');
      setTimeline([]);
      setFullOutput('');
      setCitations([]);
      setImages([]);
      setInteractionId(null);

      try {
        const res = await fetch('/api/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: trimmed, mode: activeMode }),
          signal: controller.signal,
        });
        if (runToken !== activeRunTokenRef.current) return;

        const rawText = await res.text();
        let data: {
          mode?: SearchMode;
          id?: string;
          interactionId?: string;
          status?: string;
          timeline?: ResearchTimelineStep[];
          fullOutput?: string;
          citations?: Array<{ title: string; url: string }>;
          images?: ResearchImageItem[];
          error?: string;
          hint?: string;
        } | null = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }

        if (!res.ok || !data) {
          const msg =
            [data?.error, data?.hint].filter(Boolean).join(' ') ||
            `Deep Research API returned HTTP ${res.status}. Ensure GEMINI_API_KEY is added to Environment Variables and the API routes are deployed.`;
          setErrorMsg(msg);
          setIsRunning(false);
          setStatus('failed');
          persistSnapshot(histId, trimmed, activeMode, 'failed', null, [], '', [], [], msg);
          return;
        }

        // Fast Grounded Search returns complete answer immediately
        if (data.mode === 'fast' || data.status === 'completed') {
          const nextTimeline = data.timeline || [];
          const nextOut = data.fullOutput || '';
          const nextCits = data.citations || [];
          const nextImgs = data.images || [];
          setInteractionId(data.id || null);
          setStatus('completed');
          setTimeline(nextTimeline);
          setFullOutput(nextOut);
          setCitations(nextCits);
          setImages(nextImgs);
          setIsRunning(false);
          persistSnapshot(
            histId,
            trimmed,
            'fast',
            'completed',
            data.id || null,
            nextTimeline,
            nextOut,
            nextCits,
            nextImgs,
            null
          );
          return;
        }

        // Deep Agent async polling
        if (!data.interactionId) {
          const msg = 'Research session started without an interaction ID.';
          setErrorMsg(msg);
          setIsRunning(false);
          setStatus('failed');
          persistSnapshot(histId, trimmed, 'deep', 'failed', null, [], '', [], [], msg);
          return;
        }

        const nextStatus = data.status || 'in_progress';
        setInteractionId(data.interactionId);
        setStatus(nextStatus);
        persistSnapshot(histId, trimmed, 'deep', nextStatus, data.interactionId, [], '', [], [], null);
        pollTimerRef.current = window.setTimeout(
          () =>
            pollInteraction(data.interactionId!, histId, trimmed, runToken, {
              timeline: [],
              fullOutput: '',
              citations: [],
              images: [],
            }),
          1800
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (runToken !== activeRunTokenRef.current) return;
        const msg = err instanceof Error ? err.message : 'Failed to connect to research endpoint.';
        setErrorMsg(msg);
        setIsRunning(false);
        setStatus('failed');
        persistSnapshot(histId, trimmed, activeMode, 'failed', null, [], '', [], [], msg);
      }
    },
    [query, searchMode, cancelOngoingRequest, persistSnapshot, pollInteraction]
  );

  const handlePresetClick = (preset: Exclude<PresetKind, 'custom'>) => {
    const nextPrompt = buildPresetPrompt(
      preset,
      targetName,
      targetChemblId,
      targetPdbId,
      selectedCandidate
    );
    setActivePreset(preset);
    setQuery(nextPrompt);
    runSearch(nextPrompt, searchMode);
  };

  const handleStop = () => {
    cancelOngoingRequest();
    setIsRunning(false);
    setStatus('stopped');
  };

  const handleCopyReport = () => {
    if (!fullOutput) return;
    navigator.clipboard.writeText(fullOutput);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 1600);
  };

  const searchModeItems: PillNavItem[] = useMemo(
    () => [
      { id: 'fast', label: 'Fast Grounded Search (~4s)', icon: <Zap /> },
      { id: 'deep', label: 'Deep Agent (1–3m)', icon: <Sparkles /> },
    ],
    []
  );

  const presetButtons: Array<{
    id: Exclude<PresetKind, 'custom'>;
    label: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'overview',
      label: 'All 4 Goals Overview',
      desc: 'Binding, SA, ADMET & Patents',
      icon: <BookOpen className="w-3.5 h-3.5" />,
    },
    {
      id: 'target',
      label: 'Target Biology',
      desc: 'Pocket fit & resistance',
      icon: <Search className="w-3.5 h-3.5" />,
    },
    {
      id: 'patent',
      label: 'Patent Landscape',
      desc: 'Freedom-to-operate check',
      icon: <Scale className="w-3.5 h-3.5" />,
    },
    {
      id: 'synthesis',
      label: 'Synthetic Precedent',
      desc: 'Lab reactions & yields',
      icon: <FlaskConical className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Search Control Card */}
      <div className="hf-card border hf-border rounded-xl shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b hf-border-subtle pb-4">
          <div>
            <div className="text-xs font-mono text-blue-700 dark:text-cyan-400 reading:text-amber-800">
              {targetName} · {targetChemblId} · PDB {targetPdbId}
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold hf-text mt-0.5">
              Scientific Literature &amp; Patent Search
            </h2>
            <p className="text-xs sm:text-sm hf-text-secondary mt-1">
              Click any topic button below to immediately search live science &amp; patent sources and view a plain-English comparison report.
            </p>
          </div>

          <div className="shrink-0">
            <PillNav
              items={searchModeItems}
              activeIndex={searchModeItems.findIndex((item) => item.id === searchMode)}
              onItemClick={(item) => {
                if (item.id && !isRunning) setSearchMode(item.id as SearchMode);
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
              ariaLabel="Research search speed mode"
            />
          </div>
        </div>

        {/* 1-Click Topic Preset Buttons (Run Immediately on Click) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold hf-text">1-Click Search Topics</div>
            <span className="text-[11px] font-mono hf-text-muted">
              Click any topic to update the briefing &amp; run live search
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {presetButtons.map((preset) => {
              const isActive = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handlePresetClick(preset.id)}
                  className={`w-full min-h-[64px] text-left px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 cursor-pointer ${
                    isActive ? 'hf-topic-btn--active' : 'hf-topic-btn'
                  }`}
                >
                  <span
                    className={`mt-0.5 shrink-0 ${
                      isActive ? 'text-white' : 'text-blue-600 dark:text-cyan-400 reading:text-amber-800'
                    }`}
                  >
                    {preset.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold leading-tight">{preset.label}</span>
                    <span
                      className={`block text-[11px] mt-0.5 leading-snug ${
                        isActive ? 'text-white/90' : 'hf-text-muted'
                      }`}
                    >
                      {preset.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Linked Candidate Snapshot Strip */}
        {selectedCandidate && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-3 hf-surface-2 border hf-border rounded-xl text-xs">
            <div className="col-span-2 sm:col-span-1">
              <div className="text-[10px] font-mono uppercase hf-text-muted">Active Compound</div>
              <div className="font-mono font-semibold hf-text truncate mt-0.5">
                {selectedCandidate.compound_id}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase hf-text-muted">1. Target Binding</div>
              <div className="font-mono font-semibold text-blue-700 dark:text-sky-400 mt-0.5">
                pIC50 {selectedCandidate.binding.predicted_pic50.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase hf-text-muted">2. Synthetic Ease</div>
              <div className="font-mono font-semibold hf-text mt-0.5">
                SA {selectedCandidate.sa.sa_score.toFixed(1)}/10 ({selectedCandidate.sa.complexity_class})
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase hf-text-muted">3. ADMET Safety</div>
              <div className="font-mono font-semibold hf-text mt-0.5">
                Score {selectedCandidate.admet.admet_score.toFixed(2)} · hERG {selectedCandidate.admet.herg_risk}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase hf-text-muted">4. Patent Status</div>
              <div className="font-mono font-semibold hf-text truncate mt-0.5">
                {selectedCandidate.patent.patent_flag === 'Novel Scaffold' ? 'Novel' : selectedCandidate.patent.nearest_patent_compound} ({selectedCandidate.patent.max_patent_similarity.toFixed(2)})
              </div>
            </div>
          </div>
        )}

        {/* Custom Prompt Editor & Run / Stop Controls */}
        <div className="space-y-3">
          <label htmlFor="deep-research-query" className="block text-xs font-semibold hf-text-secondary">
            Search Question (edit anytime or click a topic above)
          </label>
          <textarea
            id="deep-research-query"
            value={query}
            onChange={(e) => {
              setActivePreset('custom');
              setQuery(e.target.value);
            }}
            rows={3}
            maxLength={4000}
            className="w-full px-3.5 py-2.5 text-sm hf-text hf-surface-2 border hf-border rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
            placeholder="Ask any question about target biology, synthesis routes, ADMET safety, or patent novelty..."
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs hf-text-muted font-mono">
              {isRunning
                ? searchMode === 'fast'
                  ? 'Searching live web sources & writing plain-English summary...'
                  : `Deep Agent running (${status})...`
                : interactionId
                ? `Completed · Mode: ${searchMode === 'fast' ? 'Fast Grounded Search' : 'Deep Agent'}`
                : 'Ready — click a topic button or Run Search'}
            </div>
            <div className="flex items-center gap-2">
              {isRunning && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg hover:opacity-90"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop
                </button>
              )}
              <button
                type="button"
                onClick={() => runSearch()}
                disabled={isRunning || !query.trim()}
                className="hf-btn-blue inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {isRunning ? 'Searching...' : 'Run Search'}
              </button>
            </div>
          </div>
          <p className="text-[11px] hf-text-muted pt-1 border-t hf-border-subtle">
            Note: Results come from live Google Search-grounded Gemini models and include clickable reference links. Always verify critical findings against primary literature and patent filings.
          </p>
        </div>
      </div>

      {/* Instant Computed Briefing Based on Active Topic Button */}
      {discoveryResult && selectedCandidate && (() => {
        const activePose =
          discoveryResult.docking.docked_poses.find((p) => p.compound_id === selectedCandidate.compound_id) ||
          discoveryResult.docking.docked_poses[0] ||
          null;
        const activeRoute =
          discoveryResult.retrosynthesis.routes.find((r) => r.compound_id === selectedCandidate.compound_id) ||
          discoveryResult.retrosynthesis.routes[0] ||
          null;
        const novelCount = discoveryResult.candidates.filter((c) => c.patent.patent_flag === 'Novel Scaffold').length;
        const proxCount = discoveryResult.candidates.filter((c) => c.patent.patent_flag === 'Moderate Scaffold Proximity').length;
        const overlapCount = discoveryResult.candidates.filter((c) => c.patent.patent_flag === 'High Patent Overlap').length;
        const topicTitle =
          activePreset === 'target'
            ? 'Target Biology & Docking Fit'
            : activePreset === 'patent'
            ? 'Patent Landscape & Freedom-to-Operate'
            : activePreset === 'synthesis'
            ? 'Synthetic Precedent & Retrosynthetic Plan'
            : 'All 4 Discovery Goals & Validation Summary';

        return (
          <section className="hf-card border hf-border rounded-xl shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b hf-border-subtle pb-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-blue-700 dark:text-cyan-400 reading:text-amber-800">
                  Instant Dataset &amp; Pipeline Analysis · {selectedCandidate.compound_id}
                </div>
                <h3 className="text-base font-display font-bold hf-text mt-0.5">{topicTitle}</h3>
              </div>
              <span className="text-xs font-mono hf-text-muted">
                {discoveryResult.target.target_id} · {discoveryResult.candidates.length} ranked hits
              </span>
            </div>

            {activePreset === 'target' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Protein Family &amp; PDB</div>
                    <div className="font-semibold hf-text">{discoveryResult.target.protein_family}</div>
                    <div className="font-mono hf-text-secondary">
                      PDB {discoveryResult.target.pdb_id} · UniProt {discoveryResult.target.uniprot_id}
                    </div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Binding Affinity (QSAR)</div>
                    <div className="font-mono font-bold text-blue-700 dark:text-sky-400 text-base">
                      pIC50 {selectedCandidate.binding.predicted_pic50.toFixed(2)}
                    </div>
                    <div className="font-mono hf-text-secondary">
                      Predicted Kd {selectedCandidate.binding.predicted_kd_nm} nM
                    </div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Docking Simulation Fit</div>
                    <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-base">
                      {activePose ? `${activePose.docking_affinity_kcal_mol.toFixed(2)} kcal/mol` : 'N/A'}
                    </div>
                    <div className="font-mono hf-text-secondary">
                      {activePose ? `LE ${activePose.ligand_efficiency.toFixed(3)} · ${activePose.pose_confidence} Pose` : 'Run validation'}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1.5 text-xs">
                  <div className="font-semibold hf-text">Active-Site Pocket Residues</div>
                  <p className="hf-text-secondary leading-relaxed">
                    {discoveryResult.target.pocket_residues.join(' · ')}
                  </p>
                </div>

                {activePose && activePose.pocket_contacts.length > 0 && (
                  <div className="overflow-x-auto border hf-border rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="hf-surface-2 border-b hf-border hf-text-secondary font-mono uppercase text-[11px]">
                        <tr>
                          <th className="py-2 px-3">Pocket Residue</th>
                          <th className="py-2 px-3">Interaction Type</th>
                          <th className="py-2 px-3">Distance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9]">
                        {activePose.pocket_contacts.map((c, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-semibold hf-text">{c.residue}</td>
                            <td className="py-2 px-3 hf-text-secondary">{c.interaction}</td>
                            <td className="py-2 px-3 font-mono text-blue-700 dark:text-sky-400">{c.distance_a}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activePreset === 'patent' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Novel Scaffolds</div>
                    <div className="text-xl font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                      {novelCount} / {discoveryResult.candidates.length}
                    </div>
                    <div className="text-[11px] hf-text-muted mt-0.5">Tanimoto similarity &lt; 0.50</div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Moderate Proximity</div>
                    <div className="text-xl font-mono font-bold text-amber-700 dark:text-amber-400 mt-1">
                      {proxCount}
                    </div>
                    <div className="text-[11px] hf-text-muted mt-0.5">Tanimoto 0.50 – 0.69</div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">High Patent Overlap</div>
                    <div className="text-xl font-mono font-bold text-rose-700 dark:text-rose-400 mt-1">
                      {overlapCount}
                    </div>
                    <div className="text-[11px] hf-text-muted mt-0.5">Closest to known patented drugs</div>
                  </div>
                </div>

                <div className="overflow-x-auto border hf-border rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="hf-surface-2 border-b hf-border hf-text-secondary font-mono uppercase text-[11px]">
                      <tr>
                        <th className="py-2 px-3">Candidate</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Nearest Patented Drug</th>
                        <th className="py-2 px-3">Patent No.</th>
                        <th className="py-2 px-3">Similarity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9]">
                      {discoveryResult.candidates.slice(0, 6).map((c) => (
                        <tr key={c.compound_id}>
                          <td className="py-2 px-3 font-mono font-semibold hf-text">{c.compound_id}</td>
                          <td className="py-2 px-3 font-medium hf-text-secondary">{c.patent.patent_flag}</td>
                          <td className="py-2 px-3 hf-text">{c.patent.nearest_patent_compound}</td>
                          <td className="py-2 px-3 font-mono hf-text-muted">{c.patent.nearest_patent_number}</td>
                          <td className="py-2 px-3 font-mono font-semibold text-blue-700 dark:text-sky-400">
                            {c.patent.max_patent_similarity.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activePreset === 'synthesis' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Synthetic Accessibility</div>
                    <div className="text-xl font-mono font-bold text-blue-700 dark:text-sky-400 mt-1">
                      {selectedCandidate.sa.sa_score.toFixed(2)} / 10
                    </div>
                    <div className="text-[11px] hf-text-muted mt-0.5">
                      {selectedCandidate.sa.complexity_class} · {selectedCandidate.sa.chiral_centers} chiral centers
                    </div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Planned Reaction Steps</div>
                    <div className="text-xl font-mono font-bold hf-text mt-1">
                      {activeRoute && !activeRoute.blocked_by_safety ? `${activeRoute.step_count} steps` : 'N/A'}
                    </div>
                    <div className="text-[11px] hf-text-muted mt-0.5">
                      {discoveryResult.retrosynthesis.engine_mode}
                    </div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl">
                    <div className="text-[10px] font-mono uppercase hf-text-muted">Overall Route Yield</div>
                    <div className="text-xl font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                      {activeRoute && !activeRoute.blocked_by_safety ? `${activeRoute.overall_yield_pct}%` : 'Blocked'}
                    </div>
                    <div className="text-[11px] hf-text-muted mt-0.5">
                      Feasibility {activeRoute?.route_feasibility_score ? `${(activeRoute.route_feasibility_score * 100).toFixed(0)}%` : '—'}
                    </div>
                  </div>
                </div>

                {activeRoute && !activeRoute.blocked_by_safety && activeRoute.steps.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {activeRoute.steps.map((st) => (
                      <div key={st.step} className="p-3.5 hf-surface-2 border hf-border rounded-xl text-xs space-y-1.5">
                        <div className="flex items-center justify-between font-mono">
                          <span className="font-semibold text-blue-700 dark:text-sky-400">Step {st.step}</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">~{st.estimated_yield_pct}%</span>
                        </div>
                        <div className="font-semibold hf-text">{st.reaction}</div>
                        <div className="hf-text-muted">Reagents: {st.conditions}</div>
                        <div className="pt-1 border-t hf-border-subtle font-medium hf-text-secondary">
                          {st.precursors.join(' + ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(activePreset === 'overview' || activePreset === 'custom') && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                    <div className="font-semibold hf-text">1. Target Protein Binding</div>
                    <div className="font-mono font-bold text-blue-700 dark:text-sky-400 text-base">
                      pIC50 {selectedCandidate.binding.predicted_pic50.toFixed(2)}
                    </div>
                    <div className="hf-text-muted">
                      Docking ΔG {activePose ? `${activePose.docking_affinity_kcal_mol.toFixed(2)} kcal/mol` : '—'}
                    </div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                    <div className="font-semibold hf-text">2. Synthetic Accessibility</div>
                    <div className="font-mono font-bold hf-text text-base">
                      SA {selectedCandidate.sa.sa_score.toFixed(2)} / 10
                    </div>
                    <div className="hf-text-muted">
                      {activeRoute && !activeRoute.blocked_by_safety
                        ? `${activeRoute.step_count} steps · ${activeRoute.overall_yield_pct}% yield`
                        : selectedCandidate.sa.complexity_class}
                    </div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                    <div className="font-semibold hf-text">3. ADMET Useful vs. Harmful</div>
                    <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-base">
                      {selectedCandidate.admet.lipinski_pass ? 'Oral Ro5 Pass' : 'Ro5 Caution'} · QED {selectedCandidate.descriptors.qed}
                    </div>
                    <div className="hf-text-muted">
                      hERG: {selectedCandidate.admet.herg_risk} · Liver: {selectedCandidate.admet.hepatotoxicity_risk}
                    </div>
                  </div>
                  <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                    <div className="font-semibold hf-text">4. Patent Landscape</div>
                    <div className="font-mono font-bold hf-text text-base">
                      {selectedCandidate.patent.patent_flag === 'Novel Scaffold' ? 'Novel Scaffold' : selectedCandidate.patent.patent_flag}
                    </div>
                    <div className="hf-text-muted">
                      Closest: {selectedCandidate.patent.nearest_patent_compound} ({selectedCandidate.patent.max_patent_similarity.toFixed(2)})
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {errorMsg && (
        <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-950 dark:text-amber-200 space-y-1">
            <div className="font-semibold">Live Web Search Notice (Local Dataset Analysis Above Remains Active)</div>
            <p className="opacity-90">{errorMsg}</p>
          </div>
        </div>
      )}

      {(fullOutput || timeline.length > 0 || isRunning) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Formatted Clear Findings Report */}
          <div className="lg:col-span-2 hf-card border hf-border rounded-xl shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b hf-border-subtle pb-3">
              <div>
                <h3 className="text-base font-display font-bold hf-text">Clear Research Report</h3>
                <p className="text-xs hf-text-muted mt-0.5">
                  Structured plain-English summary, comparison table, and practical takeaways
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono hf-text-muted tabular-nums">
                  {citations.length} source{citations.length === 1 ? '' : 's'}
                </span>
                {fullOutput && (
                  <button
                    type="button"
                    onClick={handleCopyReport}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:opacity-85"
                  >
                    {copiedReport ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedReport ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
            </div>

            {fullOutput ? (
              <MarkdownReport content={fullOutput} />
            ) : (
              <div className="py-12 text-center space-y-3">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400 mx-auto" />
                <p className="text-sm hf-text-secondary">
                  {searchMode === 'fast'
                    ? 'Searching Google and organizing findings into clear sections...'
                    : 'Running multi-step Deep Agent research and synthesizing cited report...'}
                </p>
              </div>
            )}

            {images.length > 0 && (
              <div className="border-t hf-border pt-4 space-y-3">
                <h4 className="text-xs font-semibold hf-text-secondary uppercase tracking-wider">
                  Generated Figures &amp; Charts
                </h4>
                <div className="grid grid-cols-1 gap-4">
                  {images.map((img, idx) => (
                    <div key={idx} className="border hf-border rounded-xl p-3 hf-surface-2">
                      <img
                        src={`data:${img.mimeType};base64,${img.data}`}
                        alt={`Research chart ${idx + 1}`}
                        className="w-full h-auto rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar: Verified Sources & Search Steps */}
          <div className="space-y-5">
            <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b hf-border-subtle pb-2.5">
                <h3 className="text-sm font-semibold hf-text">Verified Sources</h3>
                <span className="text-xs font-mono hf-text-muted tabular-nums">
                  {citations.length} link{citations.length === 1 ? '' : 's'}
                </span>
              </div>

              {citations.length === 0 ? (
                <p className="text-xs hf-text-muted">
                  {isRunning ? 'Collecting source links...' : 'No external source links returned for this query.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                  {citations.map((cit, idx) =>
                    isSafeHttpUrl(cit.url) ? (
                      <a
                        key={idx}
                        href={cit.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2 border hf-border rounded-lg text-xs hf-text-secondary hf-surface-2 hover:border-blue-400 dark:hover:border-cyan-500 transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400 shrink-0" />
                          <span className="truncate font-medium">{cit.title || cit.url}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 hf-text-muted shrink-0" />
                      </a>
                    ) : null
                  )}
                </div>
              )}
            </div>

            <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b hf-border-subtle pb-2.5">
                <h3 className="text-sm font-semibold hf-text">Search Steps</h3>
                <span className="text-xs font-mono hf-text-muted">
                  {status === 'completed' ? (
                    <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Done
                    </span>
                  ) : (
                    <span className="text-blue-700 dark:text-sky-400">{status}</span>
                  )}
                </span>
              </div>
              {timeline.length === 0 ? (
                <p className="text-xs hf-text-muted">
                  {isRunning ? 'Running search queries...' : 'Search steps will appear here.'}
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {timeline.map((step, i) => (
                    <div key={i} className="text-xs border hf-border hf-surface-2 rounded-lg p-2.5 space-y-1">
                      <div className="font-mono text-[10px] hf-text-muted uppercase">
                        {step.type.replace(/_/g, ' ')}
                      </div>
                      <div className="hf-text-secondary leading-relaxed break-words">{step.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
