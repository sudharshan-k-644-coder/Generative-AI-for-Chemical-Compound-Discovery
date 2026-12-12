import { listTargetsResponse } from '../src/engine/discoveryEngine';
import type { VercelApiRequest, VercelApiResponse } from './_shared';
import { applyCorsAndPreflight, sendJson } from './_shared';

export default function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (applyCorsAndPreflight(req, res)) return;
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  sendJson(res, 200, listTargetsResponse());
}
