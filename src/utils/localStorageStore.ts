import type {
  DeepResearchHistoryEntry,
  DiscoveryHistoryEntry,
  DiscoveryRunResponse,
  ResearchHistoryEntry,
} from '../types/discovery';

export const HISTORY_STORAGE_KEY = 'helixforge_research_history_v1';
export const WORKSPACE_STORAGE_KEY = 'chemgen_user_workspace_v1';
export const THEME_STORAGE_KEY = 'helixforge_theme_mode';
export const STORAGE_CONSENT_KEY = 'helixforge_storage_consent';
export const MAX_CLIENT_CSV_BYTES = 1_400_000;

export type ThemeMode = 'light' | 'dark' | 'reading';

export interface UserWeights {
  binding: number;
  sa: number;
  admet: number;
  patent: number;
}

export interface UserWorkspaceDraft {
  selectedTargetId: string;
  useCustomCsv: boolean;
  customTargetName: string;
  customCsvText: string;
  uploadedFileName: string | null;
  weights: UserWeights;
  epochs: number;
  batchSize: number;
  temperature: number;
  seed: number;
  researchQuery: string;
  researchMode: 'fast' | 'deep';
  activeDiscoveryId: string | null;
}

export const DEFAULT_WEIGHTS: UserWeights = {
  binding: 0.35,
  sa: 0.2,
  admet: 0.25,
  patent: 0.2,
};

export const EMPTY_WORKSPACE_DRAFT: UserWorkspaceDraft = {
  selectedTargetId: 'EGFR',
  useCustomCsv: false,
  customTargetName: '',
  customCsvText: '',
  uploadedFileName: null,
  weights: { ...DEFAULT_WEIGHTS },
  epochs: 6,
  batchSize: 18,
  temperature: 1.0,
  seed: 42,
  researchQuery: '',
  researchMode: 'fast',
  activeDiscoveryId: null,
};

const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

export function sanitizeTextInput(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS_RE, '').slice(0, maxLen);
}

export function sanitizeMultilineInput(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS_RE, '').replace(/\r\n/g, '\n').slice(0, maxLen);
}

export function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function validateWeights(raw: unknown): UserWeights {
  const rec = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    binding: Number(clampNumber(rec.binding, 0.05, 0.8, DEFAULT_WEIGHTS.binding).toFixed(2)),
    sa: Number(clampNumber(rec.sa, 0.05, 0.8, DEFAULT_WEIGHTS.sa).toFixed(2)),
    admet: Number(clampNumber(rec.admet, 0.05, 0.8, DEFAULT_WEIGHTS.admet).toFixed(2)),
    patent: Number(clampNumber(rec.patent, 0.05, 0.8, DEFAULT_WEIGHTS.patent).toFixed(2)),
  };
}

export function validateCustomCsvInput(raw: string): {
  ok: true;
  cleaned: string;
  rowCount: number;
} | {
  ok: false;
  error: string;
} {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'CSV content must be plain text.' };
  }
  if (raw.includes('\u0000')) {
    return { ok: false, error: 'Invalid binary characters detected. Please upload a valid UTF-8 .csv file.' };
  }
  if (new Blob([raw]).size > MAX_CLIENT_CSV_BYTES) {
    return { ok: false, error: 'CSV exceeds the 1.4 MB limit. Please reduce the number of rows.' };
  }
  const cleaned = sanitizeMultilineInput(raw, MAX_CLIENT_CSV_BYTES).trim();
  if (!cleaned) {
    return { ok: false, error: 'Please upload or enter CSV data before running discovery.' };
  }
  const nonEmptyLines = cleaned.split('\n').filter((line) => line.trim().length > 0);
  if (nonEmptyLines.length < 2) {
    return {
      ok: false,
      error: 'CSV must include a header row (e.g. canonical_smiles,pchembl_value) and at least 1 compound row.',
    };
  }
  const headerLower = nonEmptyLines[0].toLowerCase();
  if (!headerLower.includes('smiles')) {
    return {
      ok: false,
      error: 'CSV header must include a SMILES column such as canonical_smiles or smiles.',
    };
  }
  return { ok: true, cleaned, rowCount: nonEmptyLines.length - 1 };
}

export function validateResearchQueryInput(raw: string): {
  ok: true;
  cleaned: string;
} | {
  ok: false;
  error: string;
} {
  const cleaned = sanitizeMultilineInput(raw, 4000).trim();
  if (cleaned.length < 4) {
    return { ok: false, error: 'Please enter at least 4 characters for your research question.' };
  }
  return { ok: true, cleaned };
}

function isValidCandidateList(candidates: unknown): boolean {
  if (!Array.isArray(candidates)) return false;
  return candidates.every((c) => {
    if (!c || typeof c !== 'object') return false;
    const rec = c as Record<string, unknown>;
    return (
      typeof rec.compound_id === 'string' &&
      typeof rec.smiles === 'string' &&
      typeof rec.composite_score === 'number' &&
      Number.isFinite(rec.composite_score) &&
      rec.binding !== null &&
      typeof rec.binding === 'object' &&
      rec.sa !== null &&
      typeof rec.sa === 'object' &&
      rec.admet !== null &&
      typeof rec.admet === 'object' &&
      rec.patent !== null &&
      typeof rec.patent === 'object' &&
      rec.descriptors !== null &&
      typeof rec.descriptors === 'object'
    );
  });
}

function isValidDiscoveryResult(raw: unknown): raw is DiscoveryRunResponse {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  if (!r.target || typeof r.target !== 'object') return false;
  const target = r.target as Record<string, unknown>;
  if (typeof target.target_id !== 'string' || typeof target.name !== 'string') return false;
  if (!isValidCandidateList(r.candidates)) return false;
  if (!r.exports || typeof r.exports !== 'object') return false;
  if (!r.docking || typeof r.docking !== 'object') return false;
  if (!r.retrosynthesis || typeof r.retrosynthesis !== 'object') return false;
  if (!r.evaluation || typeof r.evaluation !== 'object') return false;
  return true;
}

function sanitizeDiscoveryEntry(raw: unknown): DiscoveryHistoryEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.kind !== 'discovery') return null;
  if (typeof rec.id !== 'string' || !rec.id.trim()) return null;
  if (!isValidDiscoveryResult(rec.result)) return null;

  const createdAt =
    typeof rec.createdAt === 'string' && !Number.isNaN(Date.parse(rec.createdAt))
      ? rec.createdAt
      : new Date().toISOString();

  return {
    id: sanitizeTextInput(rec.id, 120),
    kind: 'discovery',
    createdAt,
    targetId: sanitizeTextInput(rec.targetId, 40) || rec.result.target.target_id,
    targetName: sanitizeTextInput(rec.targetName, 140) || rec.result.target.name,
    chemblId: sanitizeTextInput(rec.chemblId, 40) || rec.result.target.chembl_id || 'CUSTOM',
    pdbId: sanitizeTextInput(rec.pdbId, 20) || rec.result.target.pdb_id || 'N/A',
    weights: validateWeights(rec.weights),
    epochs: Math.round(clampNumber(rec.epochs, 2, 20, 6)),
    batchSize: Math.round(clampNumber(rec.batchSize, 8, 64, 18)),
    temperature: Number(clampNumber(rec.temperature, 0.3, 2.0, 1.0).toFixed(1)),
    topCompoundId: sanitizeTextInput(rec.topCompoundId, 60) || rec.result.candidates[0]?.compound_id || 'N/A',
    topScore: clampNumber(rec.topScore, 0, 10, rec.result.candidates[0]?.composite_score || 0),
    candidateCount: Math.round(clampNumber(rec.candidateCount, 0, 500, rec.result.candidates.length)),
    result: rec.result,
  };
}

function sanitizeDeepResearchEntry(raw: unknown): DeepResearchHistoryEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.kind !== 'deep_research') return null;
  if (typeof rec.id !== 'string' || !rec.id.trim()) return null;
  if (typeof rec.query !== 'string') return null;

  const createdAt =
    typeof rec.createdAt === 'string' && !Number.isNaN(Date.parse(rec.createdAt))
      ? rec.createdAt
      : new Date().toISOString();

  const citations = Array.isArray(rec.citations)
    ? rec.citations
        .filter((c): c is { title: string; url: string } => {
          if (!c || typeof c !== 'object') return false;
          const item = c as Record<string, unknown>;
          return typeof item.url === 'string' && typeof item.title === 'string';
        })
        .slice(0, 100)
    : [];

  const timeline = Array.isArray(rec.timeline)
    ? rec.timeline.filter((t) => t && typeof t === 'object' && typeof (t as Record<string, unknown>).text === 'string')
    : [];

  const images = Array.isArray(rec.images)
    ? rec.images.filter(
        (img): img is { mimeType: string; data: string } =>
          Boolean(img) &&
          typeof img === 'object' &&
          typeof (img as Record<string, unknown>).mimeType === 'string' &&
          typeof (img as Record<string, unknown>).data === 'string'
      )
    : [];

  return {
    id: sanitizeTextInput(rec.id, 120),
    kind: 'deep_research',
    createdAt,
    query: sanitizeMultilineInput(rec.query, 4000),
    targetName: sanitizeTextInput(rec.targetName, 140) || 'General Target',
    mode: rec.mode === 'deep' ? 'deep' : 'fast',
    status: sanitizeTextInput(rec.status, 40) || 'completed',
    interactionId: typeof rec.interactionId === 'string' ? sanitizeTextInput(rec.interactionId, 160) : null,
    timeline: timeline as DeepResearchHistoryEntry['timeline'],
    fullOutput: typeof rec.fullOutput === 'string' ? rec.fullOutput : '',
    citations,
    images,
    errorMsg: typeof rec.errorMsg === 'string' ? sanitizeTextInput(rec.errorMsg, 500) : null,
  };
}

export function loadStorageConsent(): boolean {
  try {
    return localStorage.getItem(STORAGE_CONSENT_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function loadThemeMode(consentEnabled: boolean): ThemeMode {
  if (!consentEnabled) return 'light';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'reading' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

export function loadHistoryEntries(consentEnabled: boolean): {
  entries: ResearchHistoryEntry[];
  warning: string | null;
} {
  if (!consentEnabled) return { entries: [], warning: null };
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw || !raw.trim()) return { entries: [], warning: null };
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return {
        entries: [],
        warning: 'Saved local history was corrupted and ignored safely. New runs will save normally.',
      };
    }

    const sanitized: ResearchHistoryEntry[] = [];
    let dropped = 0;
    for (const item of parsed) {
      const valid = sanitizeDiscoveryEntry(item) || sanitizeDeepResearchEntry(item);
      if (valid) {
        sanitized.push(valid);
      } else {
        dropped += 1;
      }
    }

    return {
      entries: sanitized,
      warning:
        dropped > 0
          ? `Recovered ${sanitized.length} valid saved item${sanitized.length === 1 ? '' : 's'} and skipped ${dropped} corrupted entry.`
          : null,
    };
  } catch {
    return {
      entries: [],
      warning: 'Saved local history could not be parsed cleanly and was skipped without losing app stability.',
    };
  }
}

export function saveHistoryEntries(
  entries: ResearchHistoryEntry[],
  consentEnabled: boolean
): { ok: boolean; error?: string } {
  if (!consentEnabled) return { ok: true };
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage is full. Older saved runs were kept untouched; remove unused entries or clear data if you want to free space.'
        : 'Unable to save to browser localStorage.',
    };
  }
}

export function loadWorkspaceDraft(
  consentEnabled: boolean,
  allowedTargetIds: Set<string>
): UserWorkspaceDraft {
  if (!consentEnabled) return { ...EMPTY_WORKSPACE_DRAFT, weights: { ...DEFAULT_WEIGHTS } };
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw || !raw.trim()) return { ...EMPTY_WORKSPACE_DRAFT, weights: { ...DEFAULT_WEIGHTS } };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...EMPTY_WORKSPACE_DRAFT, weights: { ...DEFAULT_WEIGHTS } };
    }
    const rec = parsed as Record<string, unknown>;
    const rawTarget = typeof rec.selectedTargetId === 'string' ? rec.selectedTargetId : 'EGFR';
    const selectedTargetId = allowedTargetIds.has(rawTarget) ? rawTarget : 'EGFR';

    return {
      selectedTargetId,
      useCustomCsv: Boolean(rec.useCustomCsv),
      customTargetName: sanitizeTextInput(rec.customTargetName, 120),
      customCsvText: sanitizeMultilineInput(rec.customCsvText, MAX_CLIENT_CSV_BYTES),
      uploadedFileName:
        typeof rec.uploadedFileName === 'string' && rec.uploadedFileName.trim()
          ? sanitizeTextInput(rec.uploadedFileName, 160)
          : null,
      weights: validateWeights(rec.weights),
      epochs: Math.round(clampNumber(rec.epochs, 2, 15, 6)),
      batchSize: Math.round(clampNumber(rec.batchSize, 8, 48, 18)),
      temperature: Number(clampNumber(rec.temperature, 0.4, 1.8, 1.0).toFixed(1)),
      seed: Math.round(clampNumber(rec.seed, 0, 2_000_000_000, 42)),
      researchQuery: sanitizeMultilineInput(rec.researchQuery, 4000),
      researchMode: rec.researchMode === 'deep' ? 'deep' : 'fast',
      activeDiscoveryId:
        typeof rec.activeDiscoveryId === 'string' && rec.activeDiscoveryId.trim()
          ? sanitizeTextInput(rec.activeDiscoveryId, 120)
          : null,
    };
  } catch {
    return { ...EMPTY_WORKSPACE_DRAFT, weights: { ...DEFAULT_WEIGHTS } };
  }
}

export function saveWorkspaceDraft(draft: UserWorkspaceDraft, consentEnabled: boolean): void {
  if (!consentEnabled) return;
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore quota errors on lightweight draft persistence
  }
}

export function clearAllBrowserUserData(): void {
  try {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    localStorage.removeItem(THEME_STORAGE_KEY);
    localStorage.removeItem(STORAGE_CONSENT_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
