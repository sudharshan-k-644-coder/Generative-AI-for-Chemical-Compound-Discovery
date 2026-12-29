import type { VercelApiRequest, VercelApiResponse } from './_shared.js';
import { applyCorsAndPreflight, sendJson } from './_shared.js';

export default function handler(req: VercelApiRequest, res: VercelApiResponse) {
  try {
    if (applyCorsAndPreflight(req, res)) return;
    sendJson(res, 200, {
      status: 'ok',
      runtime: 'vercel-serverless',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Health check failed.',
    });
  }
}
