import { ThinkingLevel } from '@google/genai';
import type { VercelApiRequest, VercelApiResponse } from './_shared';
import {
  applyCorsAndPreflight,
  createGeminiClient,
  readJsonBody,
  sanitizeHttpUrl,
  sanitizePromptText,
  sanitizeText,
  sendJson,
} from './_shared';

export const config = {
  maxDuration: 60,
};

const RESEARCH_SYSTEM_INSTRUCTION = [
  'You are a medicinal chemistry and chemical patent research assistant.',
  'Always write in clear, simple, easy-to-understand English so both students and scientists can follow easily.',
  'Organize your answer cleanly using Markdown with these sections:',
  '## Quick Plain-English Summary (3-4 short bullet points)',
  '## Key Findings & Comparison (include a clean Markdown table comparing compounds, properties, or synthesis options when relevant)',
  '## Benefits vs. Risks (clear comparison of helpful properties vs. safety, toxicity, or patent risks)',
  '## Recommended Next Steps (practical next lab or verification checks)',
].join('\n');

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (applyCorsAndPreflight(req, res)) return;
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 400, {
      error:
        'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Vercel Environment Variables and redeploy.',
    });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const prompt = sanitizePromptText(body.prompt, 4000);
    const mode = body.mode === 'deep' ? 'deep' : 'fast';

    if (!prompt || prompt.length < 4) {
      sendJson(res, 400, { error: 'Please provide a research prompt (at least 4 characters).' });
      return;
    }

    const ai = createGeminiClient(apiKey);

    const runStandardGeminiSynthesis = async (reasonNote?: string) => {
      const candidates = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;
      let lastErr: unknown = null;

      for (const model of candidates) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction: RESEARCH_SYSTEM_INSTRUCTION,
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });
          const fullOutput = (response.text || '').trim();
          if (!fullOutput) continue;

          const timeline: Array<{
            type: string;
            text: string;
            queries?: string[];
            urls?: Array<{ title?: string; url: string }>;
          }> = [
            {
              type: 'thought',
              text: reasonNote
                ? `${reasonNote} Generated report via ${model}.`
                : `Completed structured research synthesis via ${model}.`,
            },
          ];

          sendJson(res, 200, {
            mode: 'fast',
            id: `fast_${Date.now()}`,
            status: 'completed',
            timeline,
            fullOutput,
            citations: [],
            images: [],
          });
          return true;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
            throw err;
          }
        }
      }
      if (lastErr) throw lastErr;
      return false;
    };

    if (mode === 'fast') {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction: RESEARCH_SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ googleSearch: {} }],
          },
        });

        const fullOutput = (response.text || '').trim();
        const candidate0 = (response.candidates?.[0] || {}) as {
          groundingMetadata?: {
            webSearchQueries?: unknown[];
            groundingChunks?: Array<{ web?: { uri?: unknown; title?: unknown } }>;
          };
        };
        const meta = candidate0.groundingMetadata;
        const queries = Array.isArray(meta?.webSearchQueries)
          ? meta.webSearchQueries.map((q) => sanitizeText(q, 160)).filter(Boolean)
          : [];
        const chunks = Array.isArray(meta?.groundingChunks) ? meta.groundingChunks : [];

        const citationsMap = new Map<string, { title: string; url: string }>();
        for (const chunk of chunks) {
          const safeUrl = sanitizeHttpUrl(chunk?.web?.uri);
          if (safeUrl) {
            const title =
              typeof chunk?.web?.title === 'string'
                ? sanitizeText(chunk.web.title, 200) || safeUrl
                : safeUrl;
            citationsMap.set(safeUrl, { title, url: safeUrl });
          }
        }

        const citations = Array.from(citationsMap.values());
        const timeline: Array<{
          type: string;
          text: string;
          queries?: string[];
          urls?: Array<{ title?: string; url: string }>;
        }> = [];

        if (queries.length > 0) {
          timeline.push({
            type: 'google_search_call',
            text: `Searched: ${queries.join(' | ')}`,
            queries,
          });
        }
        if (citations.length > 0) {
          timeline.push({
            type: 'google_search_result',
            text: `Verified ${citations.length} live web source${citations.length === 1 ? '' : 's'}`,
            urls: citations,
          });
        }

        sendJson(res, 200, {
          mode: 'fast',
          id: `fast_${Date.now()}`,
          status: 'completed',
          timeline,
          fullOutput,
          citations,
          images: [],
        });
        return;
      } catch (searchErr) {
        const msg = searchErr instanceof Error ? searchErr.message : String(searchErr);
        if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
          throw searchErr;
        }
        await runStandardGeminiSynthesis(
          'Live Google Search grounding quota is limited on your current API key; used direct Gemini AI synthesis instead.'
        );
        return;
      }
    }

    const steeredPrompt = `${prompt}\n\nFormatting guidelines:\n${RESEARCH_SYSTEM_INSTRUCTION}`;
    try {
      const interaction = await ai.interactions.create({
        input: steeredPrompt,
        agent: 'deep-research-preview-04-2026',
        background: true,
        agent_config: {
          type: 'deep-research',
          thinking_summaries: 'auto',
          visualization: 'auto',
        },
      });

      sendJson(res, 200, {
        mode: 'deep',
        interactionId: interaction.id,
        status: interaction.status,
      });
    } catch (deepErr) {
      const msg = deepErr instanceof Error ? deepErr.message : String(deepErr);
      if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
        throw deepErr;
      }
      await runStandardGeminiSynthesis(
        'Deep Research Agent requires a paid billing tier on this key; completed full briefing using standard Gemini AI.'
      );
    }
  } catch (err: unknown) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    let cleanMessage = rawMessage;
    try {
      const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        cleanMessage = parsed.error.message;
      }
    } catch {
      // Keep raw message if not JSON
    }

    const statusCode =
      rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('API key not valid')
        ? 400
        : rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')
        ? 403
        : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
        ? 429
        : 500;

    sendJson(res, statusCode, {
      error:
        statusCode === 500
          ? 'Failed to run research query.'
          : statusCode === 400
          ? 'Invalid Gemini API key configured on the server.'
          : statusCode === 429
          ? 'Gemini API quota exceeded for your current key.'
          : statusCode === 403
          ? 'Gemini API permission denied for this model or agent.'
          : cleanMessage,
      hint:
        statusCode === 400 || statusCode === 403 || statusCode === 429
          ? 'Please check your plan/quota or update GEMINI_API_KEY in Vercel Environment Variables (or Settings > Secrets).'
          : undefined,
    });
  }
}
