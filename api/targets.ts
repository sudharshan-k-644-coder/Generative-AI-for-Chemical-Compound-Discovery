import { listTargetsResponse } from '../src/engine/discoveryEngine.js';
import type { VercelApiRequest, VercelApiResponse } from './_shared.js';
import { applyCorsAndPreflight, sendJson } from './_shared.js';

export default function handler(req: VercelApiRequest, res: VercelApiResponse) {
  try {
    if (applyCorsAndPreflight(req, res)) return;
    if (req.method && req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed.' });
      return;
    }
    sendJson(res, 200, listTargetsResponse());
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Failed to load targets.',
    });
  }
}
