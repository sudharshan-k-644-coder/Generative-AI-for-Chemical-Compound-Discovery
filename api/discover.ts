import { runDiscoveryPipeline } from '../src/engine/discoveryEngine.js';
import type { VercelApiRequest, VercelApiResponse } from './_shared.js';
import { applyCorsAndPreflight, readJsonBody, sanitizeText, sendJson } from './_shared.js';

const ALLOWED_TARGET_IDS = new Set(['EGFR', 'BRAF_V600E', 'SARS_COV2_MPRO', 'JAK2', 'CDK2']);
const MAX_CSV_CHARS = 1_500_000;

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (applyCorsAndPreflight(req, res)) return;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    const raw = await readJsonBody(req);
    const customCsv = typeof raw.custom_csv === 'string' ? raw.custom_csv : '';
    if (customCsv.length > MAX_CSV_CHARS) {
      sendJson(res, 400, { error: 'Uploaded ChEMBL CSV exceeds the 1.5 MB limit.' });
      return;
    }

    const rawTarget = raw.target_id ? sanitizeText(String(raw.target_id), 32) : 'EGFR';
    if (!customCsv.trim() && !ALLOWED_TARGET_IDS.has(rawTarget)) {
      sendJson(res, 400, {
        error: `Unsupported target_id. Allowed targets: ${Array.from(ALLOWED_TARGET_IDS).join(', ')}.`,
      });
      return;
    }

    const result = runDiscoveryPipeline({
      target_id: ALLOWED_TARGET_IDS.has(rawTarget) ? rawTarget : 'EGFR',
      custom_csv: customCsv,
      custom_target_name: sanitizeText(raw.custom_target_name, 120) || 'Custom ChEMBL Target',
      weights:
        raw.weights && typeof raw.weights === 'object' && !Array.isArray(raw.weights)
          ? (raw.weights as Record<string, number>)
          : undefined,
      n_epochs: typeof raw.n_epochs === 'number' ? raw.n_epochs : Number(raw.n_epochs),
      batch_size: typeof raw.batch_size === 'number' ? raw.batch_size : Number(raw.batch_size),
      temperature: typeof raw.temperature === 'number' ? raw.temperature : Number(raw.temperature),
      seed: typeof raw.seed === 'number' ? raw.seed : Number(raw.seed),
      top_k_validate:
        typeof raw.top_k_validate === 'number' ? raw.top_k_validate : Number(raw.top_k_validate),
    });

    if ('error' in result) {
      sendJson(res, 400, result);
      return;
    }
    sendJson(res, 200, result);
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Discovery failed.' });
  }
}
