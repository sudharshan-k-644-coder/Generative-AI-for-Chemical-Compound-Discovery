import type { VercelApiRequest, VercelApiResponse } from './_shared';
import { applyCorsAndPreflight, sendJson } from './_shared';

export default function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (applyCorsAndPreflight(req, res)) return;
  sendJson(res, 200, {
    status: 'ok',
    runtime: 'vercel-serverless',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
}
