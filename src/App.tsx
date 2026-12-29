import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Moon,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CandidateMolecule,
  DeepResearchHistoryEntry,
  DiscoveryHistoryEntry,
  DiscoveryRunResponse,
  ResearchHistoryEntry,
  TargetSummary,
} from './types/discovery';
import { MoleculeSvg } from './components/MoleculeSvg';
import { RadarCalibrationChart } from './components/Charts';
import { ValidationView } from './components/ValidationView';
import { EvaluationView } from './components/EvaluationView';
import { ResearchPanel } from './components/ResearchPanel';
import { RecentHistoryPanel } from './components/RecentHistoryPanel';
import { FluidSheet } from './components/FluidSheet';
import { OriginModal } from './components/OriginModal';
import { PillNav, PillNavItem } from './components/PillNav';
import { Galaxy } from './components/Galaxy';
import { LandingHero } from './components/LandingHero';
import { exportDiscoveryPdf } from './utils/pdfExporter';
import { TARGET_SUMMARIES, runDiscoveryPipeline } from './engine/discoveryEngine';
import {
  clearAllBrowserUserData,
  DEFAULT_WEIGHTS,
  EMPTY_WORKSPACE_DRAFT,
  loadHistoryEntries,
  loadStorageConsent,
  loadThemeMode,
  loadWorkspaceDraft,
  MAX_CLIENT_CSV_BYTES,
  sanitizeTextInput,
  saveHistoryEntries,
  saveWorkspaceDraft,
  STORAGE_CONSENT_KEY,
  THEME_STORAGE_KEY,
  ThemeMode,
  validateCustomCsvInput,
} from './utils/localStorageStore';

type NavTab = 'discovery' | 'validation' | 'evaluation' | 'research' | 'recent';

interface ViewHistoryState {
  showLanding: boolean;
  activeTab: NavTab;
}

const ALLOWED_TARGET_SET = new Set(TARGET_SUMMARIES.map((t) => t.target_id));
const DARK_STAR_COLORS = ['#38BDF8', '#22D3EE', '#818CF8', '#F8FAFC'];
const WIDE_HEADER_MEDIA = '(min-width: 1360px)';

function useIsWideHeader(): boolean {
  const [isWide, setIsWide] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(WIDE_HEADER_MEDIA).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(WIDE_HEADER_MEDIA);
    const onChange = (e: MediaQueryListEvent) => setIsWide(e.matches);
    setIsWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isWide;
}

export default function App() {
  const isWideHeader = useIsWideHeader();
  const [consentLocalStorage, setConsentLocalStorage] = useState<boolean>(() => loadStorageConsent());

  const [initialHistoryLoad] = useState(() => loadHistoryEntries(loadStorageConsent()));
  const [initialDraft] = useState(() => loadWorkspaceDraft(loadStorageConsent(), ALLOWED_TARGET_SET));

  const [historyEntries, setHistoryEntries] = useState<ResearchHistoryEntry[]>(initialHistoryLoad.entries);
  const [storageWarning, setStorageWarning] = useState<string | null>(initialHistoryLoad.warning);

  const [navState, setNavState] = useState<{
    history: ViewHistoryState[];
    cursor: number;
    returnedToLandingViaBack: boolean;
  }>({
    history: [{ showLanding: true, activeTab: 'discovery' }],
    cursor: 0,
    returnedToLandingViaBack: false,
  });
  const currentView = navState.history[navState.cursor] ?? { showLanding: true, activeTab: 'discovery' };
  const showLanding = currentView.showLanding;
  const activeTab = currentView.activeTab;
  const canGoBack = navState.cursor > 0;
  const canGoForward = navState.cursor < navState.history.length - 1;
  const [targets, setTargets] = useState<TargetSummary[]>(TARGET_SUMMARIES);
  const [selectedTargetId, setSelectedTargetId] = useState<string>(initialDraft.selectedTargetId);

  // Custom ChEMBL CSV upload (empty by default for new visitors)
  const [useCustomCsv, setUseCustomCsv] = useState<boolean>(initialDraft.useCustomCsv);
  const [customTargetName, setCustomTargetName] = useState<string>(initialDraft.customTargetName);
  const [customCsvText, setCustomCsvText] = useState<string>(initialDraft.customCsvText);

  // 4-objective weights & RL config
  const [weights, setWeights] = useState(initialDraft.weights);
  const [epochs, setEpochs] = useState(initialDraft.epochs);
  const [batchSize, setBatchSize] = useState(initialDraft.batchSize);
  const [temperature, setTemperature] = useState(initialDraft.temperature);
  const [seed, setSeed] = useState(initialDraft.seed);

  // Research draft state persisted in localStorage
  const [researchDraftQuery, setResearchDraftQuery] = useState(initialDraft.researchQuery);
  const [researchDraftMode, setResearchDraftMode] = useState<'fast' | 'deep'>(initialDraft.researchMode);

  // Restore last viewed Discovery run for returning users; new visitors start with null (empty state)
  const initialDiscoveryEntry = useMemo(() => {
    const discEntries = initialHistoryLoad.entries.filter(
      (e): e is DiscoveryHistoryEntry => e.kind === 'discovery'
    );
    if (discEntries.length === 0) return null;
    if (initialDraft.activeDiscoveryId) {
      const matched = discEntries.find((e) => e.id === initialDraft.activeDiscoveryId);
      if (matched) return matched;
    }
    return discEntries[0];
  }, [initialHistoryLoad.entries, initialDraft.activeDiscoveryId]);

  const [activeDiscoveryId, setActiveDiscoveryId] = useState<string | null>(
    initialDiscoveryEntry?.id ?? null
  );

  // Run state & results
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<DiscoveryRunResponse | null>(
    initialDiscoveryEntry?.result ?? null
  );
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    initialDiscoveryEntry?.result.candidates[0]?.compound_id ?? null
  );
  const [candidateFilter, setCandidateFilter] = useState<'all' | 'pareto' | 'novel'>('all');
  const [copiedSmiles, setCopiedSmiles] = useState(false);
  const [dossierOpen, setDossierOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvModalAnchor, setCsvModalAnchor] = useState<DOMRect | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(initialDraft.uploadedFileName);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [privacyModalAnchor, setPrivacyModalAnchor] = useState<DOMRect | null>(null);
  const [confirmPrivacyClear, setConfirmPrivacyClear] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [restoredResearch, setRestoredResearch] = useState<DeepResearchHistoryEntry | null>(null);
  const [workspaceResetCount, setWorkspaceResetCount] = useState(0);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode(loadStorageConsent()));

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.classList.toggle('reading', themeMode === 'reading');
    if (consentLocalStorage) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, themeMode);
      } catch {
        // Ignore storage access errors
      }
    }
  }, [themeMode, consentLocalStorage]);

  // Debounced persistence of user-entered parameters, custom CSV, and drafts in browser localStorage
  useEffect(() => {
    if (!consentLocalStorage) return;
    const timer = window.setTimeout(() => {
      saveWorkspaceDraft(
        {
          selectedTargetId,
          useCustomCsv,
          customTargetName,
          customCsvText,
          uploadedFileName,
          weights,
          epochs,
          batchSize,
          temperature,
          seed,
          researchQuery: researchDraftQuery,
          researchMode: researchDraftMode,
          activeDiscoveryId,
        },
        consentLocalStorage
      );
    }, 150);
    return () => window.clearTimeout(timer);
  }, [
    consentLocalStorage,
    selectedTargetId,
    useCustomCsv,
    customTargetName,
    customCsvText,
    uploadedFileName,
    weights,
    epochs,
    batchSize,
    temperature,
    seed,
    researchDraftQuery,
    researchDraftMode,
    activeDiscoveryId,
  ]);

  const handleResearchDraftChange = useCallback((q: string, m: 'fast' | 'deep') => {
    setResearchDraftQuery(q);
    setResearchDraftMode(m);
  }, []);

  const setStorageConsentPreference = (enabled: boolean) => {
    setConsentLocalStorage(enabled);
    setStorageNotice(null);
    try {
      localStorage.setItem(STORAGE_CONSENT_KEY, enabled ? 'true' : 'false');
      if (enabled) {
        localStorage.setItem(THEME_STORAGE_KEY, themeMode);
        const saveRes = saveHistoryEntries(historyEntries, true);
        if (!saveRes.ok && saveRes.error) {
          setStorageWarning(saveRes.error);
        }
      }
    } catch {
      // Ignore storage errors
    }
  };

  const clearAllMyData = () => {
    clearAllBrowserUserData();
    setHistoryEntries([]);
    setStorageWarning(null);
    setResult(null);
    setSelectedCandidateId(null);
    setActiveDiscoveryId(null);
    setRestoredResearch(null);
    setSelectedTargetId(EMPTY_WORKSPACE_DRAFT.selectedTargetId);
    setUseCustomCsv(false);
    setCustomTargetName('');
    setCustomCsvText('');
    setUploadedFileName(null);
    setWeights({ ...DEFAULT_WEIGHTS });
    setEpochs(EMPTY_WORKSPACE_DRAFT.epochs);
    setBatchSize(EMPTY_WORKSPACE_DRAFT.batchSize);
    setTemperature(EMPTY_WORKSPACE_DRAFT.temperature);
    setSeed(EMPTY_WORKSPACE_DRAFT.seed);
    setResearchDraftQuery('');
    setResearchDraftMode('fast');
    setRunError(null);
    setCsvError(null);
    setConfirmPrivacyClear(false);
    setWorkspaceResetCount((c) => c + 1);
    setStorageNotice('All your saved runs, custom inputs, and local settings have been permanently cleared from this browser.');
  };

  const persistHistory = (next: ResearchHistoryEntry[]) => {
    setHistoryEntries(next);
    const saveRes = saveHistoryEntries(next, consentLocalStorage);
    if (!saveRes.ok && saveRes.error) {
      setStorageWarning(saveRes.error);
    } else {
      setStorageWarning(null);
    }
  };

  const upsertHistoryEntry = useCallback(
    (entry: ResearchHistoryEntry) => {
      setHistoryEntries((prev) => {
        const without = prev.filter((item) => item.id !== entry.id);
        const next = [entry, ...without];
        const saveRes = saveHistoryEntries(next, consentLocalStorage);
        if (!saveRes.ok && saveRes.error) {
          setStorageWarning(saveRes.error);
        } else {
          setStorageWarning(null);
        }
        return next;
      });
    },
    [consentLocalStorage]
  );

  useEffect(() => {
    fetch('/api/targets')
      .then(async (r) => {
        if (!r.ok) return null;
        const text = await r.text();
        try {
          return JSON.parse(text) as { targets?: TargetSummary[] };
        } catch {
          return null;
        }
      })
      .then((data) => {
        if (data && Array.isArray(data.targets) && data.targets.length > 0) {
          setTargets(data.targets);
        }
      })
      .catch(() => {});
  }, []);

  const navigateTo = useCallback((nextShowLanding: boolean, nextTab: NavTab) => {
    setNavState((prev) => {
      const curr = prev.history[prev.cursor];
      if (curr && curr.showLanding === nextShowLanding && curr.activeTab === nextTab) {
        return prev;
      }
      const nextView: ViewHistoryState = { showLanding: nextShowLanding, activeTab: nextTab };
      const sliced = prev.history.slice(0, prev.cursor + 1);
      const nextHistory = [...sliced, nextView].slice(-40);
      const nextCursor = nextHistory.length - 1;
      try {
        window.history.pushState({ view: nextView, cursor: nextCursor }, '');
      } catch {
        // Ignore history pushState restrictions in embedded frames
      }
      return { history: nextHistory, cursor: nextCursor, returnedToLandingViaBack: false };
    });
  }, []);

  const goBack = () => {
    setNavState((prev) => {
      if (prev.cursor <= 0) return prev;
      const nextCursor = prev.cursor - 1;
      const targetView = prev.history[nextCursor];
      try {
        window.history.replaceState({ view: targetView, cursor: nextCursor }, '');
      } catch {
        // Ignore history restrictions
      }
      return {
        ...prev,
        cursor: nextCursor,
        returnedToLandingViaBack: Boolean(targetView?.showLanding),
      };
    });
  };

  const goForward = () => {
    setNavState((prev) => {
      if (prev.cursor >= prev.history.length - 1) return prev;
      const nextCursor = prev.cursor + 1;
      try {
        window.history.replaceState({ view: prev.history[nextCursor], cursor: nextCursor }, '');
      } catch {
        // Ignore history restrictions
      }
      return { ...prev, cursor: nextCursor, returnedToLandingViaBack: false };
    });
  };

  useEffect(() => {
    try {
      window.history.replaceState(
        { view: { showLanding: true, activeTab: 'discovery' }, cursor: 0 },
        ''
      );
    } catch {
      // Ignore history restrictions
    }
    const onPopState = (e: PopStateEvent) => {
      const state = e.state as { view?: ViewHistoryState; cursor?: number } | null;
      if (state && typeof state.cursor === 'number') {
        setNavState((prev) => {
          const clamped = Math.max(0, Math.min(prev.history.length - 1, state.cursor!));
          const movedBack = clamped < prev.cursor;
          const targetView = prev.history[clamped];
          return {
            ...prev,
            cursor: clamped,
            returnedToLandingViaBack: movedBack && Boolean(targetView?.showLanding),
          };
        });
      }
    };
    const onKeyNav = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyNav);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyNav);
    };
  }, []);

  const handleRunDiscoveryFromLanding = () => {
    navigateTo(false, 'discovery');
    void executeDiscovery(selectedTargetId, undefined, false);
  };

  const handleStartNewDiscovery = () => {
    const freshWeights = { ...DEFAULT_WEIGHTS };
    setSelectedTargetId(EMPTY_WORKSPACE_DRAFT.selectedTargetId);
    setUseCustomCsv(false);
    setCustomTargetName('');
    setCustomCsvText('');
    setUploadedFileName(null);
    setWeights(freshWeights);
    setEpochs(EMPTY_WORKSPACE_DRAFT.epochs);
    setBatchSize(EMPTY_WORKSPACE_DRAFT.batchSize);
    setTemperature(EMPTY_WORKSPACE_DRAFT.temperature);
    setSeed(EMPTY_WORKSPACE_DRAFT.seed);
    setResearchDraftQuery('');
    setResearchDraftMode('fast');
    setRestoredResearch(null);
    setWorkspaceResetCount((c) => c + 1);
    setCandidateFilter('all');
    setResult(null);
    setSelectedCandidateId(null);
    setActiveDiscoveryId(null);
    setRunError(null);
    setCsvError(null);
    navigateTo(false, 'discovery');
    void executeDiscovery(
      EMPTY_WORKSPACE_DRAFT.selectedTargetId,
      {
        weights: freshWeights,
        n_epochs: EMPTY_WORKSPACE_DRAFT.epochs,
        batch_size: EMPTY_WORKSPACE_DRAFT.batchSize,
        temperature: EMPTY_WORKSPACE_DRAFT.temperature,
        seed: EMPTY_WORKSPACE_DRAFT.seed,
      },
      false
    );
  };

  const handleContinueDiscovery = () => {
    if (!result) {
      const latestDiscovery = historyEntries.find(
        (entry): entry is DiscoveryHistoryEntry => entry.kind === 'discovery'
      );
      if (latestDiscovery) {
        setResult(latestDiscovery.result);
        setActiveDiscoveryId(latestDiscovery.id);
        setSelectedCandidateId(latestDiscovery.result.candidates[0]?.compound_id || null);
      }
    }
    navigateTo(false, 'recent');
  };

  const handleNavigateFromLanding = (tab: NavTab) => {
    navigateTo(false, tab);
  };

  const executeDiscovery = async (
    targetOverride?: string,
    configOverride?: {
      weights: typeof weights;
      n_epochs: number;
      batch_size: number;
      temperature: number;
      seed: number;
    },
    recordHistory: boolean = true,
    csvOverride?: {
      customCsv: string;
      customTargetName: string;
    }
  ) => {
    setIsRunning(true);
    setRunError(null);
    const cfg = configOverride || {
      weights,
      n_epochs: epochs,
      batch_size: batchSize,
      temperature,
      seed,
    };
    const usingCustom = Boolean(csvOverride) || (useCustomCsv && !targetOverride);
    const payloadCustomCsv = csvOverride ? csvOverride.customCsv : usingCustom ? customCsvText : undefined;
    const payloadTargetName = csvOverride
      ? csvOverride.customTargetName
      : usingCustom
      ? customTargetName
      : undefined;

    if (usingCustom && payloadCustomCsv !== undefined) {
      const csvCheck = validateCustomCsvInput(payloadCustomCsv);
      if (!csvCheck.ok) {
        setRunError(csvCheck.error);
        setIsRunning(false);
        return;
      }
    }

    const applyDiscoverySuccess = (typed: DiscoveryRunResponse) => {
      setResult(typed);
      if (typed.candidates?.length > 0) {
        setSelectedCandidateId(typed.candidates[0].compound_id);
      }
      if (recordHistory) {
        const top = typed.candidates[0];
        const entryId = `disc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const entry: DiscoveryHistoryEntry = {
          id: entryId,
          kind: 'discovery',
          createdAt: new Date().toISOString(),
          targetId: typed.target.target_id,
          targetName: typed.target.name,
          chemblId: typed.target.chembl_id,
          pdbId: typed.target.pdb_id,
          weights: { ...cfg.weights },
          epochs: cfg.n_epochs,
          batchSize: cfg.batch_size,
          temperature: cfg.temperature,
          topCompoundId: top?.compound_id || 'N/A',
          topScore: top?.composite_score || 0,
          candidateCount: typed.candidates.length,
          result: typed,
        };
        setActiveDiscoveryId(entryId);
        upsertHistoryEntry(entry);
      }
    };

    try {
      const requestPayload = {
        target_id: targetOverride || selectedTargetId,
        custom_csv: payloadCustomCsv,
        custom_target_name: payloadTargetName,
        weights: cfg.weights,
        n_epochs: cfg.n_epochs,
        batch_size: cfg.batch_size,
        temperature: cfg.temperature,
        seed: cfg.seed,
        top_k_validate: 8,
      };

      let typed: DiscoveryRunResponse | null = null;
      let serverError: string | null = null;

      try {
        const res = await fetch('/api/discover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestPayload),
        });
        const rawText = await res.text();
        let data: (DiscoveryRunResponse & { error?: string }) | null = null;
        try {
          data = JSON.parse(rawText) as DiscoveryRunResponse & { error?: string };
        } catch {
          data = null;
        }

        if (res.ok && data && !data.error) {
          typed = data;
        } else if (data?.error && res.status === 400) {
          serverError = data.error;
        }
      } catch {
        // Network error reaching /api/discover; fall through to local pure-TS cheminformatics engine
      }

      if (serverError) {
        setRunError(serverError);
        return;
      }

      if (!typed) {
        const fallbackOut = runDiscoveryPipeline(requestPayload);
        if ('error' in fallbackOut) {
          setRunError(fallbackOut.error);
          return;
        }
        typed = fallbackOut;
      }

      applyDiscoverySuccess(typed);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Failed to execute discovery pipeline.');
    } finally {
      setIsRunning(false);
    }
  };

  const filteredCandidates = useMemo(() => {
    if (!result) return [];
    return result.candidates.filter((c) => {
      if (candidateFilter === 'pareto') return c.pareto_optimal;
      if (candidateFilter === 'novel') return c.patent.patent_flag === 'Novel Scaffold';
      return true;
    });
  }, [result, candidateFilter]);

  const selectedCandidate: CandidateMolecule | null = useMemo(() => {
    if (!result || result.candidates.length === 0) return null;
    return (
      result.candidates.find((c) => c.compound_id === selectedCandidateId) ||
      filteredCandidates[0] ||
      result.candidates[0]
    );
  }, [result, selectedCandidateId, filteredCandidates]);

  const downloadTextFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadCsvFile = (file: File) => {
    setCsvError(null);
    const isCsvName = file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv';
    if (!isCsvName) {
      setCsvError('Please select a valid .csv file.');
      return;
    }
    if (file.size > MAX_CLIENT_CSV_BYTES) {
      setCsvError('CSV file exceeds the 1.4 MB upload limit. Please trim to at most 250 bioactivity rows.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const checked = validateCustomCsvInput(reader.result);
        if (!checked.ok) {
          setCsvError(checked.error);
          return;
        }
        setCustomCsvText(checked.cleaned);
        setUploadedFileName(sanitizeTextInput(file.name, 160));
        setCustomTargetName(
          sanitizeTextInput(file.name.replace(/\.csv$/i, '').trim(), 120) || 'Custom Target'
        );
        setUseCustomCsv(true);
      }
    };
    reader.onerror = () => {
      setCsvError('Could not read the selected CSV file.');
    };
    reader.readAsText(file);
  };

  const handleCsvUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadCsvFile(file);
    e.target.value = '';
  };

  const handleApplyCsvAndRun = () => {
    const checked = validateCustomCsvInput(customCsvText);
    if (!checked.ok) {
      setCsvError(checked.error);
      return;
    }
    const targetLabel = sanitizeTextInput(customTargetName, 120).trim() || 'Custom Target';
    setCustomCsvText(checked.cleaned);
    setCustomTargetName(targetLabel);
    setUseCustomCsv(true);
    setCsvModalOpen(false);
    executeDiscovery(undefined, undefined, true, {
      customCsv: checked.cleaned,
      customTargetName: targetLabel,
    });
  };

  const openCsvModalFromButton = (el: HTMLElement) => {
    setCsvError(null);
    setCsvModalAnchor(el.getBoundingClientRect());
    setCsvModalOpen(true);
  };

  const openPrivacyModalFromButton = (el: HTMLElement) => {
    setStorageNotice(null);
    setConfirmPrivacyClear(false);
    setPrivacyModalAnchor(el.getBoundingClientRect());
    setPrivacyModalOpen(true);
  };

  const copySmiles = (smi: string) => {
    navigator.clipboard.writeText(smi);
    setCopiedSmiles(true);
    setTimeout(() => setCopiedSmiles(false), 1500);
  };

  const weightSum = weights.binding + weights.sa + weights.admet + weights.patent || 1;

  const navItems: PillNavItem[] = useMemo(
    () => [
      { id: 'discovery', label: 'Discovery', icon: <Compass /> },
      { id: 'validation', label: 'Validation', icon: <ShieldCheck /> },
      { id: 'evaluation', label: 'Evaluation', icon: <Activity /> },
      { id: 'research', label: 'Deep Search', icon: <Search /> },
      { id: 'recent', label: 'Recent', icon: <Clock /> },
    ],
    []
  );

  const activeNavIndex = navItems.findIndex((item) => item.id === activeTab);

  const themeItems: PillNavItem[] = useMemo(
    () => [
      { id: 'light', label: 'Light', icon: <Sun /> },
      { id: 'dark', label: 'Dark', icon: <Moon /> },
      { id: 'reading', label: 'Reading', icon: <BookOpen /> },
    ],
    []
  );

  const activeThemeIndex = themeItems.findIndex((item) => item.id === themeMode);

  const candidateFilterItems: PillNavItem[] = useMemo(
    () => [
      { id: 'all', label: `All Candidates (${result?.candidates.length ?? 0})` },
      { id: 'pareto', label: 'Pareto Optimal' },
      { id: 'novel', label: 'Novel Scaffold' },
    ],
    [result?.candidates.length]
  );

  const activeCandidateFilterIndex = candidateFilterItems.findIndex(
    (item) => item.id === candidateFilter
  );

  const handleNavItemClick = useCallback(
    (item: PillNavItem) => {
      if (item.id) navigateTo(false, item.id as NavTab);
    },
    [navigateTo]
  );

  const handleThemeItemClick = useCallback((item: PillNavItem) => {
    if (item.id) setThemeMode(item.id as ThemeMode);
  }, []);

  const handleCandidateFilterClick = useCallback((item: PillNavItem) => {
    if (item.id) setCandidateFilter(item.id as 'all' | 'pareto' | 'novel');
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {showLanding ? (
        <LandingHero
          onRunDiscovery={handleRunDiscoveryFromLanding}
          onStartNewDiscovery={handleStartNewDiscovery}
          onContinueDiscovery={handleContinueDiscovery}
          shouldConfirmExistingSession={navState.returnedToLandingViaBack}
          onNavigateTab={handleNavigateFromLanding}
          onOpenPrivacy={openPrivacyModalFromButton}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          onGoBack={goBack}
          onGoForward={goForward}
          recentCount={historyEntries.length}
          targetCount={targets.length}
        />
      ) : (
      <div className="min-h-screen flex flex-col hf-canvas relative">
        {themeMode === 'dark' && (
          <div className="fixed inset-0 pointer-events-none z-0" aria-hidden="true">
            <Galaxy
              density={0.9}
              glowIntensity={0.28}
              flareIntensity={0.9}
              starSpeed={0.35}
              layers={3}
              dpr={1}
              mouseRepulsion={false}
              clickWarp={false}
              starColors={DARK_STAR_COLORS}
              transparent={true}
              opacity={0.8}
            />
          </div>
        )}

        {/* Strict Non-Overlapping Top Bar */}
        <header className="apple-chrome border-b hf-border sticky top-0 z-30">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-5 h-16 flex items-center justify-between gap-3 xl:gap-4">
            <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
              <div
                className="inline-flex items-center rounded-lg border hf-border hf-surface-2 p-0.5 shrink-0"
                role="group"
                aria-label="Page navigation history"
              >
                <button
                  type="button"
                  onClick={goBack}
                  disabled={!canGoBack}
                  aria-label="Go backward"
                  title="Back (Alt+Left)"
                  className="p-1.5 rounded-md hf-text hover:hf-surface-3 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goForward}
                  disabled={!canGoForward}
                  aria-label="Go forward"
                  title="Forward (Alt+Right)"
                  className="p-1.5 rounded-md hf-text hover:hf-surface-3 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(true, activeTab);
                }}
                title="Return to ChemGen AI Home"
                className="text-xs sm:text-sm 2xl:text-base font-display font-bold tracking-[-0.02em] leading-tight text-blue-700 dark:text-cyan-400 reading:text-amber-900 truncate min-w-0"
              >
                Generative AI for Chemical Compound Discovery
              </a>
            </div>

            {isWideHeader && (
              <div className="flex items-center justify-center shrink-0">
                <PillNav
                  items={navItems}
                  activeIndex={activeNavIndex}
                  onItemClick={handleNavItemClick}
                  theme={themeMode}
                  layout="joined"
                  size="sm"
                  surface="solid"
                  itemStyle="plain"
                  hoverEffect="glide"
                  indicator="pill"
                  collapse="never"
                  intro={false}
                  className="pill-nav--nowrap pill-nav--compact"
                  ariaLabel="Workspace navigation"
                />
              </div>
            )}

            <div className="flex items-center shrink-0">
              <PillNav
                items={themeItems}
                activeIndex={activeThemeIndex}
                onItemClick={handleThemeItemClick}
                theme={themeMode}
                layout="joined"
                size="sm"
                surface="solid"
                itemStyle="plain"
                hoverEffect="glide"
                indicator="pill"
                collapse="never"
                intro={false}
                className="pill-nav--nowrap pill-nav--compact"
                ariaLabel="Color theme mode"
              />
            </div>
          </div>
        </header>

      {/* Dedicated Second Row Navigation Below 1360px (prevents any overlap on laptops/tablets/mobile) */}
      {!isWideHeader && (
        <div className="relative z-20 hf-card border-b hf-border px-4 py-2 overflow-x-auto">
          <div className="min-w-max mx-auto flex justify-center">
            <PillNav
              items={navItems}
              activeIndex={activeNavIndex}
              onItemClick={handleNavItemClick}
              theme={themeMode}
              layout="joined"
              size="sm"
              surface="solid"
              itemStyle="plain"
              hoverEffect="glide"
              indicator="pill"
              collapse="never"
              intro={false}
              className="pill-nav--nowrap pill-nav--compact"
              ariaLabel="Horizontal workspace navigation"
            />
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-5 pb-8 space-y-5">

        {storageWarning && (
          <div className="bg-amber-50 dark:bg-amber-950/40 reading:bg-amber-100/70 border border-amber-200 dark:border-amber-800/70 rounded-xl p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{storageWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {runError && (
          <div className="bg-rose-50 dark:bg-rose-950/40 reading:bg-rose-100/70 border border-rose-200 dark:border-rose-800/70 rounded-xl p-4 flex items-center gap-3 text-sm text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{runError}</span>
          </div>
        )}

        {/* TAB 1: DISCOVERY WORKBENCH */}
        {activeTab === 'discovery' && (
          <div className="space-y-6">
            {/* Front-View Discovery Target Header with Upload ChEMBL CSV File Action */}
            <section className="hf-card border hf-border rounded-xl shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono text-blue-700 dark:text-cyan-400 reading:text-amber-800">
                  {useCustomCsv
                    ? `Custom Dataset · ${customTargetName || 'Custom Target'}${uploadedFileName ? ` · ${uploadedFileName}` : ''}`
                    : result
                    ? `${result.target.target_id} · ${result.target.chembl_id} · PDB ${result.target.pdb_id} · UniProt ${result.target.uniprot_id}`
                    : 'Multi-Objective Generative Compound Discovery'}
                </div>
                <h1 className="text-xl sm:text-2xl font-display font-bold hf-text">
                  {useCustomCsv
                    ? customTargetName || 'Custom Target'
                    : result?.target.name || 'Compound Discovery Workbench'}
                </h1>
                <p className="text-xs sm:text-sm hf-text-secondary max-w-2xl">
                  Propose novel molecular structures optimized for target protein binding, synthetic accessibility, ADMET safety, and patent novelty, then verify hits with docking simulations and retrosynthetic analysis.
                </p>
              </div>

              <div className="flex flex-col md:items-end gap-1.5 shrink-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => openCsvModalFromButton(e.currentTarget)}
                    className="hf-btn-emerald inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{useCustomCsv ? 'Update ChEMBL CSV File' : 'Upload ChEMBL CSV File'}</span>
                  </button>

                  {useCustomCsv && (
                    <button
                      type="button"
                      onClick={() => setUseCustomCsv(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium hf-text hf-surface-3 border hf-border hover:opacity-85 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Use Curated Target</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] hf-text-muted md:text-right">
                  Required: <span className="font-mono hf-text-secondary">canonical_smiles</span> &middot; Optional: <span className="font-mono hf-text-secondary">molecule_chembl_id</span>, <span className="font-mono hf-text-secondary">pchembl_value</span>
                </p>
              </div>
            </section>

            {/* Asymmetric Split Console */}
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              {/* Left Control & Parameter Column */}
              <div className="w-full lg:w-[350px] shrink-0 space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setSeed((s) => s + 1);
                    executeDiscovery();
                  }}
                  disabled={isRunning}
                  className="run-discovery-btn w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold rounded-xl disabled:opacity-50"
                >
                  {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radar className="w-4 h-4" />}
                  <span>{isRunning ? 'Running Discovery...' : 'Run Discovery'}</span>
                </button>

                <aside className="w-full hf-card border hf-border rounded-xl shadow-xs p-5 space-y-5">
                <div className="border-b hf-border-subtle pb-3.5">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" />
                    <h2 className="text-base font-semibold hf-text">Target &amp; Policy Controls</h2>
                  </div>
                  <p className="text-xs hf-text-muted mt-1">
                    Select a protein target and tune the 4 reward objectives.
                  </p>
                </div>

                {/* Target Protein Selector */}
                <div className="space-y-2.5">
                  <label htmlFor="target-select" className="block text-xs font-semibold hf-text-secondary">
                    Protein Target &amp; Bioactivity Data
                  </label>

                  {!useCustomCsv ? (
                    <>
                      <select
                        id="target-select"
                        value={selectedTargetId}
                        onChange={(e) => setSelectedTargetId(e.target.value)}
                        className="w-full px-3 py-2 text-sm hf-surface-2 border hf-border rounded-lg hf-text focus:outline-none focus:border-cyan-500"
                      >
                        {targets.length > 0 ? (
                          targets.map((t) => (
                            <option key={t.target_id} value={t.target_id}>
                              {t.target_id} — {t.chembl_id} (PDB {t.pdb_id})
                            </option>
                          ))
                        ) : (
                          <option value="EGFR">EGFR — CHEMBL203 (PDB 1M17)</option>
                        )}
                      </select>

                      {targets.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {targets.map((t) => {
                            const active = selectedTargetId === t.target_id;
                            return (
                              <button
                                key={t.target_id}
                                type="button"
                                onClick={() => setSelectedTargetId(t.target_id)}
                                className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md border whitespace-nowrap shrink-0 ${
                                  active
                                    ? 'bg-blue-600 border-blue-600 text-white'
                                    : 'hf-surface-2 hf-border hf-text-secondary hover:border-blue-400 hover:text-blue-700 dark:hover:text-cyan-300'
                                }`}
                              >
                                {t.target_id}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="p-3 bg-emerald-50/80 dark:bg-emerald-950/35 reading:bg-emerald-100/60 border border-emerald-200 dark:border-emerald-800/70 rounded-lg flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 reading:text-emerald-950 truncate">{customTargetName || 'Custom Target'}</div>
                        <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 reading:text-emerald-800 truncate">
                          {uploadedFileName || 'Custom ChEMBL CSV active'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => openCsvModalFromButton(e.currentTarget)}
                        className="px-2.5 py-1.5 text-xs font-medium hf-card border border-emerald-200 dark:border-emerald-700 rounded-md text-emerald-800 dark:text-emerald-300 hover:opacity-90 shrink-0"
                      >
                        Edit CSV
                      </button>
                    </div>
                  )}

                </div>

                {/* 1-Click Strategy Presets */}
                <div className="space-y-2 border-t hf-border pt-4">
                  <div className="text-xs font-semibold hf-text">Optimization Presets</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      {
                        label: 'Balanced',
                        w: { binding: 0.35, sa: 0.2, admet: 0.25, patent: 0.2 },
                      },
                      {
                        label: 'Potency First',
                        w: { binding: 0.55, sa: 0.15, admet: 0.15, patent: 0.15 },
                      },
                      {
                        label: 'Easy Synthesis',
                        w: { binding: 0.25, sa: 0.45, admet: 0.2, patent: 0.1 },
                      },
                      {
                        label: 'Novel IP',
                        w: { binding: 0.3, sa: 0.15, admet: 0.15, patent: 0.4 },
                      },
                    ].map((preset) => {
                      const isMatch =
                        weights.binding === preset.w.binding &&
                        weights.sa === preset.w.sa &&
                        weights.admet === preset.w.admet &&
                        weights.patent === preset.w.patent;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setWeights(preset.w)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border text-left whitespace-nowrap ${
                            isMatch
                              ? 'bg-blue-50 dark:bg-sky-950/60 reading:bg-amber-100/80 border-blue-300 dark:border-cyan-700 reading:border-amber-400 text-blue-800 dark:text-cyan-200 reading:text-amber-950 font-semibold'
                              : 'hf-surface-2 hf-border hf-text-secondary hover:hf-text'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Objective Reward Weights */}
                <div className="space-y-3 border-t hf-border pt-4">
                  <div className="text-xs font-semibold hf-text">Objective Reward Weights</div>
                  {(
                    [
                      {
                        key: 'binding',
                        label: '1. Target Protein Binding',
                        hint: 'How strongly the molecule fits and binds to the target protein.',
                      },
                      {
                        key: 'sa',
                        label: '2. Synthetic Accessibility',
                        hint: 'How easy and practical the compound is to make in a lab.',
                      },
                      {
                        key: 'admet',
                        label: '3. ADMET Properties',
                        hint: 'Drug-likeness, absorption, metabolism, and toxicity safety.',
                      },
                      {
                        key: 'patent',
                        label: '4. Patent Landscape',
                        hint: 'How chemically novel the scaffold is versus existing patents.',
                      },
                    ] as const
                  ).map((item) => {
                    const val = weights[item.key];
                    const sharePct = Math.round((val / weightSum) * 100);
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="hf-text-secondary font-medium">{item.label}</span>
                          <span className="font-mono tabular-nums font-semibold hf-text">
                            {val.toFixed(2)} ({sharePct}%)
                          </span>
                        </div>
                        <p className="text-[11px] hf-text-muted leading-snug">{item.hint}</p>
                        <input
                          type="range"
                          min={0.05}
                          max={0.8}
                          step={0.05}
                          value={val}
                          onChange={(e) =>
                            setWeights((prev) => ({ ...prev, [item.key]: parseFloat(e.target.value) }))
                          }
                          className="w-full accent-blue-600 dark:accent-cyan-500"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* RL Hyperparameters */}
                <div className="space-y-3 border-t hf-border pt-4">
                  <div className="text-xs font-semibold hf-text">RL &amp; Sampling Parameters</div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="rl-epochs" className="block text-[11px] hf-text-muted mb-1">Epochs</label>
                      <input
                        id="rl-epochs"
                        type="number"
                        min={2}
                        max={15}
                        value={epochs}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (Number.isFinite(parsed)) {
                            setEpochs(Math.round(Math.max(2, Math.min(15, parsed))));
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums hf-surface-2 border hf-border hf-text rounded-lg focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="rl-batch" className="block text-[11px] hf-text-muted mb-1">Batch</label>
                      <input
                        id="rl-batch"
                        type="number"
                        min={8}
                        max={48}
                        value={batchSize}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (Number.isFinite(parsed)) {
                            setBatchSize(Math.round(Math.max(8, Math.min(48, parsed))));
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums hf-surface-2 border hf-border hf-text rounded-lg focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="rl-temp" className="block text-[11px] hf-text-muted mb-1">Temp</label>
                      <input
                        id="rl-temp"
                        type="number"
                        min={0.4}
                        max={1.8}
                        step={0.1}
                        value={temperature}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (Number.isFinite(parsed)) {
                            setTemperature(Number(Math.max(0.4, Math.min(1.8, parsed)).toFixed(1)));
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums hf-surface-2 border hf-border hf-text rounded-lg focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  </div>
                </div>
                </aside>
              </div>

              {/* Right Main Viewport Stage */}
              <div className="flex-1 min-w-0 space-y-6 w-full">
                {!result && isRunning && (
                  <div className="hf-card border hf-border rounded-xl p-12 text-center space-y-3 shadow-xs">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400 mx-auto" />
                    <p className="text-sm hf-text-secondary">
                      Executing SMILES-VAE generation, multi-objective RL optimization, docking, and retrosynthesis...
                    </p>
                  </div>
                )}

                {!result && !isRunning && (() => {
                  const activeTarget = targets.find((t) => t.target_id === selectedTargetId) || targets[0];
                  return (
                    <div className="hf-card border hf-border rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b hf-border-subtle pb-4">
                        <div className="space-y-1">
                          <div className="text-xs font-mono text-blue-700 dark:text-cyan-400 reading:text-amber-800">
                            {activeTarget
                              ? `${activeTarget.target_id} · ${activeTarget.chembl_id} · PDB ${activeTarget.pdb_id}`
                              : 'Ready for Discovery Run'}
                          </div>
                          <h2 className="text-lg sm:text-xl font-display font-bold hf-text">
                            {useCustomCsv ? customTargetName || 'Custom Target' : activeTarget?.name || 'Compound Discovery Workbench'}
                          </h2>
                          <p className="text-xs sm:text-sm hf-text-secondary">
                            Click <strong>Run Discovery</strong> on the left or below to generate novel compounds, rank them across all 4 objectives, and run docking + retrosynthesis validation.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSeed((s) => s + 1);
                            executeDiscovery();
                          }}
                          className="hf-btn-blue inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Radar className="w-4 h-4" />
                          <span>Run Discovery Now</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                          <div className="font-semibold hf-text">1. Target Binding</div>
                          <div className="hf-text-muted">QSAR + Tanimoto affinity (pIC50 &amp; Kd)</div>
                        </div>
                        <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                          <div className="font-semibold hf-text">2. Synthetic Ease</div>
                          <div className="hf-text-muted">SA score (1–10) &amp; multi-step routes</div>
                        </div>
                        <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                          <div className="font-semibold hf-text">3. ADMET Safety</div>
                          <div className="hf-text-muted">Lipinski Ro5, QED, hERG &amp; DILI screen</div>
                        </div>
                        <div className="p-3.5 hf-surface-2 border hf-border rounded-xl space-y-1">
                          <div className="font-semibold hf-text">4. Patent Novelty</div>
                          <div className="hf-text-muted">Freedom-to-operate vs. approved drugs</div>
                        </div>
                      </div>

                      {activeTarget && (
                        <div className="p-3.5 hf-surface-2 border hf-border rounded-xl text-xs space-y-1">
                          <div className="font-semibold hf-text">Active-Site Pocket Residues</div>
                          <div className="hf-text-secondary font-mono">
                            {activeTarget.pocket_residues.join(' · ')}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {result && (
                  <>
                    {result.csv_warnings?.length > 0 && (
                      <div className="bg-amber-50/85 dark:bg-amber-950/35 reading:bg-amber-100/70 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-3 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                        <div className="flex items-center gap-2 font-semibold">
                          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                          <span>CSV Dataset Parse Notices ({result.csv_warnings.length})</span>
                        </div>
                        <ul className="list-disc pl-6 space-y-0.5 opacity-90">
                          {result.csv_warnings.slice(0, 5).map((warn, idx) => (
                            <li key={idx}>{warn}</li>
                          ))}
                        </ul>
                        {result.csv_warnings.length > 5 && (
                          <div className="pl-6 text-[11px] font-mono opacity-80">
                            + {result.csv_warnings.length - 5} additional row notice(s)
                          </div>
                        )}
                      </div>
                    )}
                    {/* 4-Column Clinical Telemetry KPI Strip */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
                        <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
                          Safe Ranked Hits
                        </div>
                        <div className="mt-1.5 flex items-baseline">
                          <span className="text-2xl font-mono font-bold tabular-nums kpi-value hf-text">
                            {result.evaluation.safe_ranked_count}
                          </span>
                          <span className="text-xs font-mono hf-text-muted ml-1.5">
                            / {result.evaluation.total_sampled}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-mono text-emerald-700 dark:text-emerald-400 reading:text-emerald-800">
                          Validity {(result.evaluation.validity * 100).toFixed(1)}%
                        </div>
                      </div>

                      <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
                        <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
                          Top Composite Score
                        </div>
                        <div className="mt-1.5 flex items-baseline">
                          <span className="text-2xl font-mono font-bold tabular-nums kpi-value text-blue-700 dark:text-sky-400 reading:text-blue-800">
                            {result.evaluation.objective_stats.composite.max.toFixed(3)}
                          </span>
                          <span className="text-xs font-mono hf-text-muted ml-1.5">max</span>
                        </div>
                        <div className="mt-1 text-xs font-mono hf-text-muted">
                          Mean {result.evaluation.objective_stats.composite.mean.toFixed(3)}
                        </div>
                      </div>

                      <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
                        <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
                          Top Binding pIC50
                        </div>
                        <div className="mt-1.5 flex items-baseline">
                          <span className="text-2xl font-mono font-bold tabular-nums kpi-value hf-text">
                            {result.candidates[0]?.binding.predicted_pic50.toFixed(2) ?? '—'}
                          </span>
                          <span className="text-xs font-mono hf-text-muted ml-1.5">top hit</span>
                        </div>
                        <div className="mt-1 text-xs font-mono hf-text-muted">
                          Kd {result.candidates[0]?.binding.predicted_kd_nm ?? '—'} nM
                        </div>
                      </div>

                      <div className="hf-card border hf-border rounded-xl p-4 shadow-xs">
                        <div className="text-[11px] font-mono uppercase tracking-wider hf-text-muted">
                          Patent-Novel Rate
                        </div>
                        <div className="mt-1.5 flex items-baseline">
                          <span className="text-2xl font-mono font-bold tabular-nums kpi-value text-emerald-700 dark:text-emerald-400 reading:text-emerald-800">
                            {(result.evaluation.novelty * 100).toFixed(1)}
                          </span>
                          <span className="text-xs font-mono hf-text-muted ml-1.5">%</span>
                        </div>
                        <div className="mt-1 text-xs font-mono hf-text-muted">
                          Pareto front: {result.evaluation.pareto_front_count}
                        </div>
                      </div>
                    </div>

                    {/* Toolbar: Filter & PDF/CSV/SDF Export */}
                    <div className="flex flex-wrap items-center justify-between gap-4 hf-card border hf-border rounded-xl shadow-xs px-4 py-3">
                      <PillNav
                        items={candidateFilterItems}
                        activeIndex={activeCandidateFilterIndex}
                        onItemClick={handleCandidateFilterClick}
                        theme={themeMode}
                        layout="joined"
                        size="sm"
                        surface="solid"
                        itemStyle="plain"
                        hoverEffect="glide"
                        indicator="pill"
                        collapse="never"
                        intro={false}
                        ariaLabel="Candidate filter"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono hf-text-muted mr-1">Exports:</span>
                        <button
                          type="button"
                          onClick={() =>
                            exportDiscoveryPdf({
                              result,
                              selectedCandidate,
                              weights,
                              epochs,
                              batchSize,
                              temperature,
                              filterLabel:
                                candidateFilter === 'all'
                                  ? 'All Candidates'
                                  : candidateFilter === 'pareto'
                                  ? 'Pareto Optimal'
                                  : 'Novel Scaffold',
                            })
                          }
                          className="hf-btn-blue inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Download PDF
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              result.exports.csv,
                              `compound_discovery_${result.target.target_id.toLowerCase()}_candidates.csv`,
                              'text/csv;charset=utf-8'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:hf-text whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Export CSV
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              result.exports.sdf,
                              `compound_discovery_${result.target.target_id.toLowerCase()}_candidates.sdf`,
                              'chemical/x-mdl-sdfile;charset=utf-8'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border hf-border rounded-lg hf-text-secondary hf-surface-2 hover:hf-text whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Export SDF (V2000)
                        </button>
                      </div>
                    </div>

                    {/* Candidate Ranking Table + Selected Candidate Inspector */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                      {/* Ranked Table */}
                      <div className="xl:col-span-7 hf-card border hf-border rounded-xl shadow-xs overflow-hidden">
                        <div className="px-4 py-3.5 border-b hf-border hf-surface-2 flex items-center justify-between">
                          <h2 className="text-sm font-semibold hf-text">Ranked Multi-Objective Candidates</h2>
                          <span className="text-xs font-mono hf-text-muted">
                            Click row to inspect
                          </span>
                        </div>
                        <div className="overflow-x-auto max-h-[580px]">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="hf-surface-2 border-b hf-border hf-text-secondary font-mono uppercase text-[11px] sticky top-0 z-10">
                              <tr>
                                <th className="py-2.5 px-3">Rank / ID</th>
                                <th className="py-2.5 px-3">Score</th>
                                <th className="py-2.5 px-3">pIC50</th>
                                <th className="py-2.5 px-3">SA</th>
                                <th className="py-2.5 px-3">ADMET</th>
                                <th className="py-2.5 px-3">Patent Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9]">
                              {filteredCandidates.map((cand) => {
                                const isSelected = selectedCandidate?.compound_id === cand.compound_id;
                                return (
                                  <tr
                                    key={cand.compound_id}
                                    tabIndex={0}
                                    aria-selected={isSelected}
                                    onClick={() => setSelectedCandidateId(cand.compound_id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setSelectedCandidateId(cand.compound_id);
                                      }
                                    }}
                                    className={`cursor-pointer transition-[background-color] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500 ${
                                      isSelected
                                        ? 'bg-sky-50/90 dark:bg-sky-950/45 reading:bg-amber-100/70'
                                        : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/50 reading:hover:bg-[#F4EBDA]'
                                    }`}
                                  >
                                    <td className="py-2.5 px-3">
                                      <div className="font-mono font-semibold hf-text">
                                        <span className={isSelected ? 'text-blue-700 dark:text-cyan-400 reading:text-amber-900' : 'hf-text-muted'}>
                                          #{cand.rank}
                                        </span>{' '}
                                        · {cand.compound_id}
                                      </div>
                                      <div className="text-[11px] hf-text-muted">
                                        {cand.scaffold_name}
                                        {cand.pareto_optimal ? ' · Pareto Front' : ''}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-semibold tabular-nums">
                                      <div className="text-blue-700 dark:text-sky-400 reading:text-blue-800">{cand.composite_score.toFixed(3)}</div>
                                      <div className="w-12 h-1 hf-surface-3 rounded-full mt-1 overflow-hidden">
                                        <div
                                          className="h-full bg-blue-600 dark:bg-cyan-500 rounded-full"
                                          style={{ width: `${Math.min(100, cand.composite_score * 100)}%` }}
                                        />
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono tabular-nums text-blue-700 dark:text-sky-400 reading:text-blue-800 font-medium">
                                      {cand.binding.predicted_pic50.toFixed(2)}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono tabular-nums text-cyan-700 dark:text-cyan-400 reading:text-cyan-800 font-medium">
                                      {cand.sa.sa_score.toFixed(2)}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono tabular-nums text-emerald-700 dark:text-emerald-400 reading:text-emerald-800 font-medium">
                                      {cand.admet.admet_score.toFixed(2)}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span
                                        className={`font-mono text-[11px] font-medium ${
                                          cand.patent.patent_flag === 'Novel Scaffold'
                                            ? 'text-emerald-700 dark:text-emerald-400 reading:text-emerald-800'
                                            : cand.patent.patent_flag === 'Moderate Scaffold Proximity'
                                            ? 'text-amber-700 dark:text-amber-400 reading:text-amber-800'
                                            : 'text-rose-700 dark:text-rose-400 reading:text-rose-800'
                                        }`}
                                      >
                                        {cand.patent.patent_flag === 'Novel Scaffold'
                                          ? 'Novel'
                                          : cand.patent.patent_flag === 'Moderate Scaffold Proximity'
                                          ? 'Proximity'
                                          : 'Overlap'}{' '}
                                        ({cand.patent.max_patent_similarity.toFixed(2)})
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Selected Molecule Deep Inspector */}
                      <div className="xl:col-span-5 hf-card border hf-border rounded-xl shadow-xs p-5 space-y-5">
                        {selectedCandidate ? (
                          <>
                            <div className="flex items-start justify-between gap-2 border-b hf-border-subtle pb-3">
                              <div>
                                <div className="text-xs font-mono hf-text-muted">
                                  Rank #{selectedCandidate.rank} · {selectedCandidate.descriptors.formula} · MW {selectedCandidate.descriptors.mw} Da
                                </div>
                                <h3 className="text-base font-semibold hf-text mt-0.5">
                                  {selectedCandidate.compound_id} — {selectedCandidate.scaffold_name}
                                </h3>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono text-sm font-bold text-indigo-700 dark:text-indigo-400 reading:text-indigo-800 tabular-nums">
                                  {selectedCandidate.composite_score.toFixed(3)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setDossierOpen(true)}
                                  title="Open interruptible gesture-driven dossier drawer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 dark:text-cyan-300 reading:text-amber-900 bg-blue-50 dark:bg-sky-950/50 reading:bg-amber-100/70 border border-blue-200 dark:border-sky-800 reading:border-amber-300 hover:opacity-90 rounded-lg"
                                >
                                  <Maximize2 className="w-3 h-3" />
                                  <span>Dossier</span>
                                </button>
                              </div>
                            </div>

                            {/* 2D Structure Canvas with Lab Grid & Atom Key */}
                            <div
                              className="border hf-border rounded-xl p-3 flex flex-col items-center"
                              style={{
                                backgroundColor: 'var(--mol-grid-bg)',
                                backgroundImage: 'radial-gradient(var(--mol-grid-dot) 0.8px, transparent 0.8px)',
                                backgroundSize: '14px 14px',
                              }}
                            >
                              <MoleculeSvg smiles={selectedCandidate.smiles} width={340} height={190} />
                              <div className="w-full mt-2 pt-2 border-t hf-border flex items-center justify-between gap-2 text-[10px] font-mono hf-text-muted">
                                <span>Atoms: N blue · O red · S amber · F/Cl green</span>
                                <button
                                  type="button"
                                  onClick={() => copySmiles(selectedCandidate.smiles)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-cyan-400 reading:text-amber-900 hover:opacity-80 shrink-0"
                                >
                                  {copiedSmiles ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                  {copiedSmiles ? 'Copied' : 'Copy SMILES'}
                                </button>
                              </div>
                              <code className="w-full mt-1.5 text-[11px] font-mono hf-text-secondary truncate hf-card px-2 py-1 rounded border hf-border">
                                {selectedCandidate.smiles}
                              </code>
                            </div>

                            {/* 4-Axis Calibration Radar */}
                            <RadarCalibrationChart
                              binding={selectedCandidate.binding.binding_score}
                              sa={selectedCandidate.sa.sa_normalized}
                              admet={selectedCandidate.admet.admet_score}
                              patent={selectedCandidate.patent.patent_novelty}
                            />

                            {/* Physicochemical & Patent Breakdown */}
                            <div className="space-y-3 text-xs border-t hf-border pt-4">
                              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                                <div className="p-2.5 hf-surface-2 border hf-border rounded-lg">
                                  <div className="text-[10px] hf-text-muted">cLogP</div>
                                  <div className="font-semibold hf-text mt-0.5">{selectedCandidate.descriptors.clogp}</div>
                                </div>
                                <div className="p-2.5 hf-surface-2 border hf-border rounded-lg">
                                  <div className="text-[10px] hf-text-muted">TPSA (Å²)</div>
                                  <div className="font-semibold hf-text mt-0.5">{selectedCandidate.descriptors.tpsa}</div>
                                </div>
                                <div className="p-2.5 hf-surface-2 border hf-border rounded-lg">
                                  <div className="text-[10px] hf-text-muted">QED</div>
                                  <div className="font-semibold hf-text mt-0.5">{selectedCandidate.descriptors.qed}</div>
                                </div>
                                <div className="p-2.5 hf-surface-2 border hf-border rounded-lg">
                                  <div className="text-[10px] hf-text-muted">HBD / HBA</div>
                                  <div className="font-semibold hf-text mt-0.5">
                                    {selectedCandidate.descriptors.hbd} / {selectedCandidate.descriptors.hba}
                                  </div>
                                </div>
                                <div className="p-2.5 hf-surface-2 border hf-border rounded-lg">
                                  <div className="text-[10px] hf-text-muted">RotBonds</div>
                                  <div className="font-semibold hf-text mt-0.5">{selectedCandidate.descriptors.rotatable_bonds}</div>
                                </div>
                                <div className="p-2.5 hf-surface-2 border hf-border rounded-lg">
                                  <div className="text-[10px] hf-text-muted">SA Score</div>
                                  <div className="font-semibold hf-text mt-0.5">{selectedCandidate.sa.sa_score} / 10</div>
                                </div>
                              </div>

                              <div className="space-y-1.5 pt-1">
                                <div className="flex justify-between gap-2">
                                  <span className="hf-text-secondary">Lipinski Ro5 &amp; Veber Oral Rules</span>
                                  <span className={`font-mono font-medium ${selectedCandidate.admet.lipinski_pass ? 'text-emerald-700 dark:text-emerald-400 reading:text-emerald-800' : 'text-rose-700 dark:text-rose-400 reading:text-rose-800'}`}>
                                    {selectedCandidate.admet.lipinski_pass ? 'Ro5 Pass' : 'Ro5 Fail'} ({selectedCandidate.admet.lipinski_violations} viol.) ·{' '}
                                    {selectedCandidate.admet.veber_pass ? 'Veber Pass' : 'Veber Fail'}
                                  </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="hf-text-secondary">hERG Cardiotoxicity / Hepatotoxicity</span>
                                  <span className="font-mono hf-text">
                                    hERG: {selectedCandidate.admet.herg_risk} · DILI: {selectedCandidate.admet.hepatotoxicity_risk}
                                  </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="hf-text-secondary">Nearest Patented Scaffold</span>
                                  <span className="font-mono hf-text text-right">
                                    {selectedCandidate.patent.nearest_patent_compound} ({selectedCandidate.patent.nearest_patent_number}) · Tanimoto {selectedCandidate.patent.max_patent_similarity}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="py-12 text-center text-sm hf-text-muted">
                            No candidates match the current filter.
                          </div>
                        )}
                      </div>
                    </div>

                  {/* Controlled Substance & Toxin Exclusion Log */}
                  <div className="hf-card border hf-border rounded-xl shadow-xs p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <h3 className="text-sm font-semibold hf-text">Safety &amp; Controlled Substance Exclusion Log</h3>
                      </div>
                      <span className="text-xs font-mono hf-text-muted tabular-nums">
                        {result.safety_exclusions.length} scaffold{result.safety_exclusions.length === 1 ? '' : 's'} blocked
                      </span>
                    </div>
                    {result.safety_exclusions.length === 0 ? (
                      <p className="text-xs hf-text-muted">
                        No generated structures triggered controlled substance or acute toxin structural exclusions in this run.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 reading:divide-[#E8DEC9] border hf-border rounded-lg overflow-hidden">
                        {result.safety_exclusions.map((ex, idx) => (
                          <div key={idx} className="p-3 text-xs flex flex-col md:flex-row md:items-center justify-between gap-2 bg-rose-50/40 dark:bg-rose-950/30 reading:bg-rose-100/45">
                            <div className="space-y-0.5">
                              <div className="font-medium text-rose-700 dark:text-rose-400 reading:text-rose-800">
                                Blocked: {ex.matched_class} ({ex.category})
                              </div>
                              <div className="hf-text-secondary">{ex.reason}</div>
                            </div>
                            <code className="font-mono text-[11px] hf-text-muted hf-card px-2 py-1 border hf-border rounded shrink-0">
                              {ex.smiles}
                            </code>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: VALIDATION (DOCKING + RETROSYNTHESIS) */}
        {activeTab === 'validation' &&
          (result ? (
            <ValidationView result={result} />
          ) : (
            <div className="hf-card border hf-border rounded-xl p-12 text-center space-y-3">
              {isRunning ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400 mx-auto" />
                  <p className="text-sm hf-text-secondary">Running docking and retrosynthetic validation...</p>
                </>
              ) : (
                <p className="text-sm hf-text-secondary">Run discovery to generate docking poses and synthesis routes.</p>
              )}
            </div>
          ))}

        {/* TAB 3: EVALUATION & DISTRIBUTIONS */}
        {activeTab === 'evaluation' &&
          (result ? (
            <EvaluationView
              result={result}
              themeMode={themeMode}
              onInspectCandidate={(compoundId) => {
                setSelectedCandidateId(compoundId);
                navigateTo(false, 'discovery');
              }}
            />
          ) : (
            <div className="hf-card border hf-border rounded-xl p-12 text-center space-y-3">
              {isRunning ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400 mx-auto" />
                  <p className="text-sm hf-text-secondary">Computing model evaluation metrics and distributions...</p>
                </>
              ) : (
                <p className="text-sm hf-text-secondary">Run discovery to evaluate validity, novelty, and score distributions.</p>
              )}
            </div>
          ))}

        {/* TAB 4: AUTONOMOUS DEEP RESEARCH */}
        {activeTab === 'research' && (
          <ResearchPanel
            key={workspaceResetCount}
            targetName={result?.target.name || 'EGFR Kinase'}
            targetChemblId={result?.target.chembl_id || 'CHEMBL203'}
            targetPdbId={result?.target.pdb_id || '1M17'}
            selectedCandidate={selectedCandidate}
            discoveryResult={result}
            isRunningDiscovery={isRunning}
            weights={weights}
            onRunDiscovery={() => {
              setSeed((s) => s + 1);
              executeDiscovery();
            }}
            restoredEntry={restoredResearch}
            initialQuery={researchDraftQuery}
            initialMode={researchDraftMode}
            onDraftChange={handleResearchDraftChange}
            themeMode={themeMode}
            onSaveHistory={upsertHistoryEntry}
          />
        )}

        {/* TAB 5: RECENT RESEARCH HISTORY */}
        {activeTab === 'recent' && (
          <RecentHistoryPanel
            entries={historyEntries}
            hasSavedWorkspaceData={Boolean(
              customCsvText.trim() || customTargetName.trim() || researchDraftQuery.trim()
            )}
            themeMode={themeMode}
            onRestoreDiscovery={(entry) => {
              setSelectedTargetId(entry.targetId === 'CUSTOM' ? 'EGFR' : entry.targetId);
              setWeights(entry.weights);
              setEpochs(entry.epochs);
              setBatchSize(entry.batchSize);
              setTemperature(entry.temperature);
              setResult(entry.result);
              setActiveDiscoveryId(entry.id);
              setSelectedCandidateId(entry.result.candidates[0]?.compound_id || null);
              navigateTo(false, 'discovery');
            }}
            onRestoreDeepResearch={(entry) => {
              setRestoredResearch(entry);
              navigateTo(false, 'research');
            }}
            onDeleteEntry={(id) => {
              const next = historyEntries.filter((e) => e.id !== id);
              persistHistory(next);
              if (activeDiscoveryId === id) {
                setActiveDiscoveryId(null);
              }
            }}
            onClearAll={clearAllMyData}
          />
        )}
      </main>

      {/* Footer with Hypothesis Disclaimer, Data Transparency & Clear Data Access */}
      <footer className="relative z-10 border-t hf-border hf-card/70 mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs hf-text-muted">
          <span>
            Generative AI for Chemical Compound Discovery · Generated candidates and predicted affinities are computational hypotheses requiring wet-lab validation. Controlled substances and acute toxins are automatically excluded.
          </span>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={(e) => openPrivacyModalFromButton(e.currentTarget)}
              className="text-blue-700 dark:text-cyan-400 reading:text-amber-900 font-medium hover:underline"
            >
              Privacy, Local Storage &amp; AI Notice
            </button>
          </div>
        </div>
      </footer>

      {/* Origin-Anchored Modal for Custom ChEMBL CSV Upload */}
      <OriginModal
        open={csvModalOpen}
        anchorRect={csvModalAnchor}
        onClose={() => setCsvModalOpen(false)}
        title="Upload ChEMBL CSV Dataset"
        subtitle="Header row + at least 1 compound row · Max 1.4 MB · Up to 250 rows"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[11px] hf-text-muted">
              {customCsvText.trim()
                ? uploadedFileName
                  ? `Ready: ${uploadedFileName}`
                  : 'CSV data ready to run'
                : 'Upload a .csv file or paste data above'}
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium hf-text-secondary hf-surface-3 hover:opacity-85 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!customCsvText.trim()}
                onClick={handleApplyCsvAndRun}
                className="hf-btn-emerald inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <span>Enter &amp; Run Discovery</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-3.5">
          {/* Simple-English CSV Requirements Guide */}
          <div className="hf-surface-2 border hf-border rounded-xl p-3 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold hf-text">
              <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>What should be in your CSV file?</span>
            </div>
            <ul className="space-y-1 text-xs hf-text-secondary leading-relaxed">
              <li>
                <span className="font-mono font-semibold hf-text">canonical_smiles</span> (or <span className="font-mono hf-text">smiles</span>) — <strong className="hf-text">Required.</strong> The chemical structure code.
              </li>
              <li>
                <span className="font-mono font-semibold hf-text">molecule_chembl_id</span> (or <span className="font-mono hf-text">id</span>) — <em>Optional.</em> The compound name or ID.
              </li>
              <li>
                <span className="font-mono font-semibold hf-text">pchembl_value</span> (or <span className="font-mono hf-text">pic50</span>) — <em>Optional.</em> A potency number from 0 to 15 (uses <span className="font-mono">7.0</span> if blank).
              </li>
            </ul>
            <p className="text-[11px] hf-text-muted pt-1 border-t hf-border-subtle">
              Keep it as a <strong>.csv</strong> file under <strong>1.4 MB</strong> and up to <strong>250 rows</strong>. Any extra columns are safely ignored.
            </p>
          </div>

          {csvError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{csvError}</span>
            </div>
          )}

          {/* Drag-and-Drop CSV Upload Zone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingCsv(true);
            }}
            onDragLeave={() => setIsDraggingCsv(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingCsv(false);
              const file = e.dataTransfer.files?.[0];
              if (file) loadCsvFile(file);
            }}
            className={`flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed rounded-xl cursor-pointer transition-[background-color,border-color] duration-150 ${
              isDraggingCsv
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 reading:bg-emerald-100/70'
                : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/25 reading:bg-emerald-100/40 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/45'
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Upload className="w-4 h-4" />
            </div>
            <div className="text-center">
              <div className="text-xs font-semibold hf-text">
                {uploadedFileName
                  ? `Loaded: ${uploadedFileName} (click or drop to replace)`
                  : 'Click to browse or drop your ChEMBL .CSV file here'}
              </div>
              <div className="text-[11px] hf-text-muted mt-0.5">
                {uploadedFileName
                  ? 'Click "Enter & Run Discovery" below to start'
                  : 'Supports standard ChEMBL bioactivity exports (up to 1.4 MB)'}
              </div>
            </div>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvUploadFile} className="hidden" />
          </label>

          <div className="space-y-1">
            <label htmlFor="custom-target-name" className="text-xs font-medium hf-text-secondary">Target Name</label>
            <input
              id="custom-target-name"
              type="text"
              maxLength={120}
              value={customTargetName}
              onChange={(e) => setCustomTargetName(e.target.value.replace(/[\x00-\x1F\x7F]/g, ''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customCsvText.trim()) {
                  e.preventDefault();
                  handleApplyCsvAndRun();
                }
              }}
              placeholder="Custom Target Name"
              className="w-full px-3 py-2 text-xs hf-surface-2 border hf-border hf-text rounded-lg focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="custom-csv-textarea" className="text-xs font-medium hf-text-secondary">
                CSV Preview / Direct Edit
              </label>
              {customCsvText && (
                <button
                  type="button"
                  onClick={() => {
                    setCsvError(null);
                    setCustomCsvText('');
                    setUploadedFileName(null);
                  }}
                  className="text-[11px] font-medium hf-text-muted hover:text-rose-600 cursor-pointer"
                >
                  Clear CSV Input
                </button>
              )}
            </div>

            <textarea
              id="custom-csv-textarea"
              value={customCsvText}
              onChange={(e) => {
                setCsvError(null);
                setCustomCsvText(e.target.value);
              }}
              rows={4}
              placeholder={'molecule_chembl_id,canonical_smiles,pchembl_value,standard_type\nCHEMBL_ID,SMILES_STRING,7.50,IC50'}
              className="w-full p-2.5 text-xs font-mono hf-surface-2 border hf-border hf-text rounded-lg focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </OriginModal>

      {/* Interruptible 1:1 Gesture-Driven Candidate Dossier Drawer */}
      <FluidSheet
        open={dossierOpen && selectedCandidate !== null}
        onClose={() => setDossierOpen(false)}
        title={
          selectedCandidate
            ? `${selectedCandidate.compound_id} — ${selectedCandidate.scaffold_name || 'Candidate Dossier'}`
            : 'Candidate Dossier'
        }
        subtitle={
          selectedCandidate
            ? `Rank #${selectedCandidate.rank} · ${selectedCandidate.descriptors.formula} · MW ${selectedCandidate.descriptors.mw} Da · Drag down or press Close`
            : undefined
        }
      >
        {selectedCandidate && result && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="border hf-border rounded-xl p-4 hf-surface-2 flex flex-col items-center">
                <MoleculeSvg smiles={selectedCandidate.smiles} width={320} height={190} />
                <code className="mt-2 pt-2 border-t hf-border-subtle w-full text-center text-[11px] font-mono hf-text-secondary break-all">
                  {selectedCandidate.smiles}
                </code>
              </div>
              <RadarCalibrationChart
                binding={selectedCandidate.binding.binding_score}
                sa={selectedCandidate.sa.sa_normalized}
                admet={selectedCandidate.admet.admet_score}
                patent={selectedCandidate.patent.patent_novelty}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
              <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                <div className="text-[10px] hf-text-muted uppercase">Predicted pIC50</div>
                <div className="text-lg font-bold text-blue-700 dark:text-sky-400 reading:text-blue-800 mt-0.5">
                  {selectedCandidate.binding.predicted_pic50.toFixed(2)}
                </div>
                <div className="text-[11px] hf-text-muted">Kd {selectedCandidate.binding.predicted_kd_nm} nM</div>
              </div>
              <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                <div className="text-[10px] hf-text-muted uppercase">SA Score</div>
                <div className="text-lg font-bold hf-text mt-0.5">
                  {selectedCandidate.sa.sa_score.toFixed(2)} / 10
                </div>
                <div className="text-[11px] hf-text-muted">{selectedCandidate.sa.complexity_class}</div>
              </div>
              <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                <div className="text-[10px] hf-text-muted uppercase">ADMET / QED</div>
                <div className="text-lg font-bold hf-text mt-0.5">
                  {selectedCandidate.admet.admet_score.toFixed(3)}
                </div>
                <div className="text-[11px] hf-text-muted">QED {selectedCandidate.descriptors.qed}</div>
              </div>
              <div className="p-3 hf-surface-2 border hf-border rounded-lg">
                <div className="text-[10px] hf-text-muted uppercase">Patent Novelty</div>
                <div className="text-lg font-bold hf-text mt-0.5">
                  {selectedCandidate.patent.patent_novelty.toFixed(3)}
                </div>
                <div className="text-[11px] hf-text-muted">
                  Tanimoto {selectedCandidate.patent.max_patent_similarity} ({selectedCandidate.patent.nearest_patent_compound})
                </div>
              </div>
            </div>

            <div className="border-t hf-border pt-4 text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <span className="hf-text-secondary">Lipinski &amp; Veber Compliance</span>
                <span className="font-mono hf-text">
                  {selectedCandidate.admet.lipinski_pass ? 'Ro5 Pass' : 'Ro5 Fail'} ({selectedCandidate.admet.lipinski_violations} viol.) ·{' '}
                  {selectedCandidate.admet.veber_pass ? 'Veber Pass' : 'Veber Fail'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="hf-text-secondary">Toxicity Screening</span>
                <span className="font-mono hf-text">
                  hERG: {selectedCandidate.admet.herg_risk} ({selectedCandidate.admet.herg_probability}) · Hepatotoxicity: {selectedCandidate.admet.hepatotoxicity_risk}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="hf-text-secondary">Nearest Patented Reference</span>
                <span className="font-mono hf-text text-right">
                  {selectedCandidate.patent.nearest_patent_compound} · {selectedCandidate.patent.nearest_patent_number} ({selectedCandidate.patent.nearest_patent_assignee})
                </span>
              </div>
            </div>
          </div>
        )}
      </FluidSheet>
    </div>
      )}

      {/* Origin-Anchored Modal for Privacy, Local Storage & AI Transparency */}
      <OriginModal
        open={privacyModalOpen}
        anchorRect={privacyModalAnchor}
        onClose={() => setPrivacyModalOpen(false)}
        title="Privacy, Local Storage & AI Notice"
        subtitle="Control browser storage preferences and review data handling"
      >
        <div className="space-y-4 text-xs hf-text-secondary leading-relaxed">
          <div className="p-3 hf-surface-2 border hf-border rounded-lg space-y-1.5">
            <div className="font-semibold hf-text">1. Local Discovery &amp; CSV Processing</div>
            <p>
              Molecule generation, scoring, docking, and retrosynthesis execute inside the local cheminformatics engine. Uploaded ChEMBL CSVs are processed per run and are not written to an external database.
            </p>
          </div>

          <div className="p-3 hf-surface-2 border hf-border rounded-lg space-y-1.5">
            <div className="font-semibold hf-text">2. Four-Pillar Deep Search Reports</div>
            <p>
              The <strong>Deep Search</strong> tab generates all diagrams, charts, tables, and downloadable PDF dossiers locally in your browser from the active discovery run covering target protein binding, synthetic accessibility, ADMET properties, and patent landscape considerations. No external API key is required.
            </p>
          </div>

          <div className="p-3 hf-surface-2 border hf-border rounded-lg space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold hf-text">Save Recent History &amp; Theme in Browser Storage</div>
                <p className="text-[11px] hf-text-muted mt-0.5">
                  Stores past runs and theme preference in this browser&apos;s localStorage without cookies or third-party trackers.
                </p>
              </div>
              <input
                id="local-storage-consent-toggle"
                type="checkbox"
                checked={consentLocalStorage}
                onChange={(e) => setStorageConsentPreference(e.target.checked)}
                aria-label="Save recent history and theme in browser localStorage"
                className="mt-1 h-4 w-4 accent-blue-600 shrink-0"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t hf-border-subtle">
              <span className="text-[11px] font-mono hf-text-muted">
                Saved entries in this browser: {historyEntries.length}
              </span>
              {!confirmPrivacyClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmPrivacyClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg hover:opacity-90 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear my data</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmPrivacyClear(false)}
                    className="px-2.5 py-1.5 text-xs font-medium hf-card border hf-border hf-text rounded-lg hover:opacity-85 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={clearAllMyData}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                  >
                    Confirm Clear
                  </button>
                </div>
              )}
            </div>

            {storageNotice && (
              <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-[11px] text-emerald-800 dark:text-emerald-200">
                {storageNotice}
              </div>
            )}
          </div>
        </div>
      </OriginModal>
    </MotionConfig>
  );
}
