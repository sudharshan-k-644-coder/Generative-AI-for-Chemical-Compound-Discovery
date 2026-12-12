import type { VercelApiRequest, VercelApiResponse } from '../_shared';
import {
  applyCorsAndPreflight,
  createGeminiClient,
  sanitizeHttpUrl,
  sanitizeText,
  sendJson,
} from '../_shared';

const INTERACTION_ID_RE = /^[a-zA-Z0-9_-]{4,128}$/;
const SAFE_IMAGE_MIME_RE = /^image\/(png|jpeg|jpg|webp)$/i;

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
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

  try {
    const ai = createGeminiClient(apiKey);
    const interaction = await ai.interactions.get(interactionId);
    const steps = Array.isArray((interaction as { steps?: unknown[] }).steps)
      ? (interaction as { steps: Array<Record<string, unknown>> }).steps
      : [];

    let fullOutput = '';
    const timeline: Array<{
      type: string;
      text: string;
      queries?: string[];
      urls?: Array<{ title?: string; url: string }>;
    }> = [];
    const citationsMap = new Map<string, { title: string; url: string }>();
    const images: Array<{ mimeType: string; data: string }> = [];

    for (const step of steps) {
      const stepType = String(step.type || '');
      if (stepType === 'thought') {
        const summaryArr = Array.isArray(step.summary) ? step.summary : [];
        const thoughtText = summaryArr
          .map((c: Record<string, unknown>) => (typeof c.text === 'string' ? c.text : ''))
          .join('');
        if (thoughtText) timeline.push({ type: 'thought', text: thoughtText });
      } else if (stepType === 'google_search_call') {
        const args = (step.arguments || {}) as Record<string, unknown>;
        const queries = Array.isArray(args.queries)
          ? args.queries.map(String)
          : typeof args.query === 'string'
          ? [args.query]
          : [];
        timeline.push({
          type: 'google_search_call',
          text: queries.length ? `Searching: ${queries.join(' | ')}` : 'Executing web search',
          queries,
        });
      } else if (stepType === 'google_search_result') {
        const resultItems = Array.isArray(step.result) ? step.result : [];
        const urls: Array<{ title?: string; url: string }> = [];
        for (const item of resultItems) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            const safeUrl = sanitizeHttpUrl(rec.url);
            const title = typeof rec.title === 'string' ? sanitizeText(rec.title, 200) : safeUrl || '';
            if (safeUrl) {
              urls.push({ title, url: safeUrl });
              citationsMap.set(safeUrl, { title, url: safeUrl });
            }
          }
        }
        if (urls.length > 0) {
          timeline.push({
            type: 'google_search_result',
            text: `Retrieved ${urls.length} source${urls.length === 1 ? '' : 's'}`,
            urls,
          });
        }
      } else if (stepType === 'url_context_call') {
        const args = (step.arguments || {}) as Record<string, unknown>;
        const urlsRaw = Array.isArray(args.urls)
          ? args.urls.map(sanitizeHttpUrl).filter((u): u is string => u !== null)
          : [];
        timeline.push({
          type: 'url_context_call',
          text: urlsRaw.length ? `Reading source: ${urlsRaw[0]}` : 'Inspecting reference page',
        });
      } else if (stepType === 'model_output') {
        const contentArr = Array.isArray(step.content) ? step.content : [];
        for (const part of contentArr) {
          if (part && typeof part === 'object') {
            const p = part as Record<string, unknown>;
            if (p.type === 'text' && typeof p.text === 'string') {
              fullOutput += p.text;
            } else if (
              p.type === 'image' &&
              typeof p.data === 'string' &&
              typeof p.mime_type === 'string' &&
              SAFE_IMAGE_MIME_RE.test(p.mime_type) &&
              images.length < 6
            ) {
              images.push({ mimeType: p.mime_type, data: p.data });
            }
          }
        }
      }
    }

    sendJson(res, 200, {
      id: interaction.id,
      mode: 'deep',
      status: interaction.status,
      error: (interaction as { error?: unknown }).error || null,
      timeline,
      fullOutput,
      citations: Array.from(citationsMap.values()),
      images,
    });
  } catch (err: unknown) {
    console.error('Failed to poll research interaction:', err instanceof Error ? err.message : String(err));
    sendJson(res, 500, { error: 'Unable to retrieve research session status.' });
  }
}
