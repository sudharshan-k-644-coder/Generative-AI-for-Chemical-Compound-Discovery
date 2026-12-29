import type { VercelApiRequest, VercelApiResponse } from './_shared.js';
import {
  applyCorsAndPreflight,
  readJsonBody,
  sanitizePromptText,
  sendJson,
} from './_shared.js';
import {
  createGeminiClient,
  extractInteractionResult,
  RESEARCH_SYSTEM_INSTRUCTION,
} from './_gemini.js';

export const config = {
  maxDuration: 60,
};

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  try {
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

    const body = await readJsonBody(req);
    const prompt = sanitizePromptText(body.prompt, 4000);
    const mode = body.mode === 'deep' ? 'deep' : 'fast';

    if (!prompt || prompt.length < 4) {
      sendJson(res, 400, { error: 'Please provide a research prompt (at least 4 characters).' });
      return;
    }

    const ai = createGeminiClient(apiKey);
    const deepAi = createGeminiClient(apiKey, 'v1beta');

    const runStandardGeminiSynthesis = async (): Promise<boolean> => {
      const candidates = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;
      let lastErr: unknown = null;

      for (const model of candidates) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const interaction = await ai.interactions.create({
              model,
              input: prompt,
              system_instruction: RESEARCH_SYSTEM_INSTRUCTION,
              ...(model === 'gemini-4-hydrogen'
                ? { generation_config: { thinking_level: 'low' as const } }
                : {}),
              store: false,
            });
            const { fullOutput, citations, images } = extractInteractionResult(interaction);
            if (!fullOutput) break;

            sendJson(res, 200, {
              mode: 'fast',
              id: `fast_${Date.now()}`,
              status: 'completed',
              timeline: [],
              fullOutput,
              citations,
              images,
            });
            return true;
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
              throw err;
            }
            const isTransient =
              msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
            if (isTransient && attempt === 0) {
              await new Promise((resolve) => setTimeout(resolve, 1200));
              continue;
            }
            break;
          }
        }
      }
      if (lastErr) throw lastErr;
      return false;
    };

    if (mode === 'fast') {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: prompt,
          system_instruction: RESEARCH_SYSTEM_INSTRUCTION,
          generation_config: { thinking_level: 'low' as const },
          tools: [{ type: 'google_search' }],
          store: false,
        });

        const { fullOutput, citations, images } = extractInteractionResult(interaction);
        if (!fullOutput) {
          throw new Error('Empty grounded search response.');
        }

        sendJson(res, 200, {
          mode: 'fast',
          id: `fast_${Date.now()}`,
          status: 'completed',
          timeline: [],
          fullOutput,
          citations,
          images,
        });
        return;
      } catch (searchErr) {
        const msg = searchErr instanceof Error ? searchErr.message : String(searchErr);
        if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
          throw searchErr;
        }
        const ok = await runStandardGeminiSynthesis();
        if (!ok) {
          sendJson(res, 502, { error: 'Received an empty response from Gemini. Please try again.' });
        }
        return;
      }
    }

    const steeredPrompt = `${prompt}\n\nFormatting guidelines:\n${RESEARCH_SYSTEM_INSTRUCTION}`;
    try {
      const interaction = await deepAi.interactions.create({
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
      const ok = await runStandardGeminiSynthesis();
      if (!ok) {
        sendJson(res, 502, { error: 'Received an empty response from Gemini. Please try again.' });
      }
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
        : rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
        ? 503
        : 500;

    sendJson(res, statusCode, {
      error:
        statusCode === 503
          ? 'Gemini AI is temporarily busy due to high demand. Please retry in a few seconds.'
          : statusCode === 500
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
