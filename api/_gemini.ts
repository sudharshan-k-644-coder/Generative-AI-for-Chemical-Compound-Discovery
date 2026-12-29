import { GoogleGenAI } from '@google/genai';
import { sanitizeHttpUrl, sanitizeText } from './_shared.js';

export const SAFE_IMAGE_MIME_RE = /^image\/(png|jpeg|jpg|webp)$/i;

export const RESEARCH_SYSTEM_INSTRUCTION = [
  'You are a medicinal chemistry and chemical patent research assistant.',
  'Always write in clear, simple, easy-to-understand English so both students and scientists can follow easily.',
  'Organize your answer cleanly using Markdown with these sections:',
  '## Quick Plain-English Summary (3-4 short bullet points)',
  '## Key Findings & Comparison (include a clean Markdown table comparing compounds, properties, or synthesis options when relevant)',
  '## Benefits vs. Risks (clear comparison of helpful properties vs. safety, toxicity, or patent risks)',
  '## Recommended Next Steps (practical next lab or verification checks)',
].join('\n');

export function createGeminiClient(apiKey: string, apiVersion?: 'v1' | 'v1beta'): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ExtractedInteractionResult {
  fullOutput: string;
  citations: Array<{ title: string; url: string }>;
  images: Array<{ mimeType: string; data: string }>;
}

export function extractInteractionResult(interaction: unknown): ExtractedInteractionResult {
  const rec = (interaction && typeof interaction === 'object' ? interaction : {}) as {
    output_text?: unknown;
    steps?: unknown[];
  };
  const steps = Array.isArray(rec.steps) ? (rec.steps as Array<Record<string, unknown>>) : [];

  let collectedText = '';
  const citationsMap = new Map<string, { title: string; url: string }>();
  const images: Array<{ mimeType: string; data: string }> = [];

  for (const step of steps) {
    const stepType = String(step?.type || '');
    if (stepType === 'google_search_result') {
      const resultItems = Array.isArray(step.result) ? step.result : [];
      for (const item of resultItems) {
        if (item && typeof item === 'object') {
          const itemRec = item as Record<string, unknown>;
          const safeUrl = sanitizeHttpUrl(itemRec.url);
          if (safeUrl) {
            const title =
              typeof itemRec.title === 'string'
                ? sanitizeText(itemRec.title, 200) || safeUrl
                : safeUrl;
            citationsMap.set(safeUrl, { title, url: safeUrl });
          }
        }
      }
    } else if (stepType === 'model_output') {
      const contentArr = Array.isArray(step.content) ? step.content : [];
      for (const part of contentArr) {
        if (!part || typeof part !== 'object') continue;
        const p = part as Record<string, unknown>;
        if (p.type === 'text' && typeof p.text === 'string') {
          collectedText += p.text;
          const annotations = Array.isArray(p.annotations) ? p.annotations : [];
          for (const ann of annotations) {
            if (!ann || typeof ann !== 'object') continue;
            const annRec = ann as Record<string, unknown>;
            if (annRec.type === 'url_citation') {
              const safeUrl = sanitizeHttpUrl(annRec.url);
              if (safeUrl && !citationsMap.has(safeUrl)) {
                const title =
                  typeof annRec.title === 'string'
                    ? sanitizeText(annRec.title, 200) || safeUrl
                    : safeUrl;
                citationsMap.set(safeUrl, { title, url: safeUrl });
              }
            }
          }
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

  const outputText = typeof rec.output_text === 'string' ? rec.output_text.trim() : '';
  return {
    fullOutput: outputText || collectedText.trim(),
    citations: Array.from(citationsMap.values()),
    images,
  };
}
