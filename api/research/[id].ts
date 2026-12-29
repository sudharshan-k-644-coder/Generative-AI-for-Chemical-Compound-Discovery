import type { VercelApiRequest, VercelApiResponse } from '../_shared.js';
import { applyCorsAndPreflight, sendJson } from '../_shared.js';
import { createGeminiClient, extractInteractionResult } from '../_gemini.js';

const INTERACTION_ID_RE = /^[a-zA-Z0-9_-]{4,128}$/;

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  try {
    if (applyCorsAndPreflight(req, res)) return;
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      sendJson(res, 400, { error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
    const interactionId = String(rawId || req.url?.split('/').pop()?.split('?')[0] || '');
    if (!INTERACTION_ID_RE.test(interactionId)) {
      sendJson(res, 400, { error: 'Invalid research interaction ID format.' });
      return;
    }

    const ai = createGeminiClient(apiKey, 'v1beta');
    const interaction = await ai.interactions.get(interactionId);
    const { fullOutput, citations, images } = extractInteractionResult(interaction);

    sendJson(res, 200, {
      id: interaction.id,
      mode: 'deep',
      status: interaction.status,
      error: (interaction as { error?: unknown }).error || null,
      timeline: [],
      fullOutput,
      citations,
      images,
    });
  } catch (err: unknown) {
    console.error('Failed to poll research interaction:', err instanceof Error ? err.message : String(err));
    sendJson(res, 500, { error: 'Unable to retrieve research session status.' });
  }
}
