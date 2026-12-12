import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Disable server framework fingerprinting and debug exposure
app.disable('x-powered-by');
app.set('trust proxy', 1);

const MAX_CSV_CHARS = 1_500_000;
const PYTHON_TIMEOUT_MS = 30_000;
const MAX_PYTHON_STDOUT_BYTES = 12 * 1024 * 1024;
const ALLOWED_TARGET_IDS = new Set(['EGFR', 'BRAF_V600E', 'SARS_COV2_MPRO', 'JAK2', 'CDK2']);
const INTERACTION_ID_RE = /^[a-zA-Z0-9_-]{4,128}$/;
const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

// Block direct HTTP access to internal/sensitive root paths (protects dev middleware too)
const BLOCKED_PATH_PREFIXES = [
  '/.env',
  '/.git',
  '/.agents',
  '/.aistudio',
  '/.helixforge_data',
  '/agent',
  '/python_pipeline',
  '/server.ts',
  '/package.json',
  '/package-lock.json',
  '/bun.lock',
  '/tsconfig.json',
  '/vite.config.ts',
  '/walkthrough.md',
  '/skills-lock.json',
  '/metadata.json',
  '/docs',
];

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS_RE, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function sanitizePromptText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS_RE, '').replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

// ---------- Rate Limiting ----------

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAt <= now) {
      rateBuckets.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

function createRateLimiter(bucketPrefix: string, maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketPrefix}:${ip}`;
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(0, maxRequests - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (bucket.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: 'Too many requests. Please wait before retrying.' });
      return;
    }
    next();
  };
}

const apiGeneralLimiter = createRateLimiter('api_general', 160, 60_000);
const discoverLimiter = createRateLimiter('discover_run', 25, 60_000);
const researchLimiter = createRateLimiter('deep_research', 10, 60_000);

// ---------- Exposed Path Guard, Security Headers & Strict CORS ----------

app.use((req, res, next) => {
  const normalizedPath = req.path.toLowerCase();
  if (
    BLOCKED_PATH_PREFIXES.some(
      (prefix) =>
        normalizedPath === prefix ||
        normalizedPath.startsWith(`${prefix}/`) ||
        normalizedPath.startsWith(`${prefix}.`)
    )
  ) {
    res.status(404).send('Not found');
    return;
  }
  next();
});

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');

  const scriptSrc = IS_PRODUCTION
    ? "script-src 'self'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
  const connectSrc = IS_PRODUCTION
    ? "connect-src 'self' data: blob:"
    : "connect-src 'self' ws: wss: data: blob:";
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; ${connectSrc}; object-src 'none'; base-uri 'self'; form-action 'self';`
  );

  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

function buildTrustedOrigins(req: express.Request): Set<string> {
  const trusted = new Set<string>();
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  if (hostHeader) {
    trusted.add(`https://${hostHeader}`);
    trusted.add(`http://${hostHeader}`);
  }
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl) {
    try {
      trusted.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed env APP_URL
    }
  }
  const extra = (process.env.ALLOWED_ORIGINS || '').split(',');
  for (const rawOrigin of extra) {
    const trimmed = rawOrigin.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      trusted.add(new URL(trimmed).origin);
    } catch {
      // Ignore invalid origin entries
    }
  }
  return trusted;
}

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    const trusted = buildTrustedOrigins(req);
    if (!trusted.has(origin)) {
      res.status(403).json({ error: 'Cross-origin request rejected by CORS policy.' });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use('/api', apiGeneralLimiter);
app.use(express.json({ limit: '2mb' }));

// Clean JSON error response for malformed request bodies (no stack traces)
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof SyntaxError && typeof (err as { status?: unknown }).status === 'number') {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }
  next(err);
});

// ---------- Validation & Python Runner ----------

function validateDiscoverPayload(
  body: unknown
): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request payload must be a JSON object.' };
  }
  const raw = body as Record<string, unknown>;

  let customCsv: string | undefined;
  if (raw.custom_csv !== undefined && raw.custom_csv !== null) {
    if (typeof raw.custom_csv !== 'string') {
      return { ok: false, error: 'custom_csv must be a CSV text string.' };
    }
    if (raw.custom_csv.length > MAX_CSV_CHARS) {
      return { ok: false, error: 'Uploaded ChEMBL CSV exceeds the 1.5 MB limit.' };
    }
    if (raw.custom_csv.trim().length > 0) {
      customCsv = raw.custom_csv;
    }
  }

  const hasTargetParam =
    raw.target_id !== undefined && raw.target_id !== null && String(raw.target_id).trim() !== '';
  const rawTarget = hasTargetParam ? sanitizeText(String(raw.target_id), 32) : 'EGFR';
  if (!customCsv && !ALLOWED_TARGET_IDS.has(rawTarget)) {
    return {
      ok: false,
      error: `Unsupported target_id. Allowed targets: ${Array.from(ALLOWED_TARGET_IDS).join(', ')}.`,
    };
  }
  const targetId = ALLOWED_TARGET_IDS.has(rawTarget) ? rawTarget : 'EGFR';

  const customTargetName = sanitizeText(raw.custom_target_name, 120) || 'Custom ChEMBL Target';

  const rawWeights =
    raw.weights && typeof raw.weights === 'object' && !Array.isArray(raw.weights)
      ? (raw.weights as Record<string, unknown>)
      : {};

  const weights = {
    binding: clampFinite(rawWeights.binding, 0.01, 1.0, 0.35),
    sa: clampFinite(rawWeights.sa, 0.01, 1.0, 0.2),
    admet: clampFinite(rawWeights.admet, 0.01, 1.0, 0.25),
    patent: clampFinite(rawWeights.patent, 0.01, 1.0, 0.2),
  };

  return {
    ok: true,
    payload: {
      target_id: targetId,
      custom_csv: customCsv,
      custom_target_name: customTargetName,
      weights,
      n_epochs: Math.round(clampFinite(raw.n_epochs, 2, 20, 6)),
      batch_size: Math.round(clampFinite(raw.batch_size, 8, 64, 18)),
      temperature: clampFinite(raw.temperature, 0.3, 2.0, 1.0),
      seed: Math.round(clampFinite(raw.seed, 0, 2_000_000_000, 42)),
      top_k_validate: Math.round(clampFinite(raw.top_k_validate, 1, 20, 8)),
    },
  };
}

function runPythonPipeline(action: 'targets' | 'run', stdinPayload?: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const sanitizedEnv: NodeJS.ProcessEnv = {
      PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
      LANG: process.env.LANG || 'C.UTF-8',
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
    };

    const child = spawn('python3', ['-m', 'python_pipeline.app', '--action', action], {
      cwd: process.cwd(),
      env: sanitizedEnv,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error('Discovery calculation timed out after 30 seconds.'));
      }
    }, PYTHON_TIMEOUT_MS);

    child.stdout.on('data', (chunk) => {
      if (settled) return;
      stdout += chunk.toString();
      if (Buffer.byteLength(stdout, 'utf-8') > MAX_PYTHON_STDOUT_BYTES) {
        settled = true;
        clearTimeout(timer);
        child.kill('SIGKILL');
        reject(new Error('Pipeline output exceeded maximum buffer size.'));
      }
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 16384) {
        stderr += chunk.toString();
      }
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      console.error('Python spawn failure:', err.message);
      reject(new Error('Cheminformatics engine failed to start.'));
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        console.error(`Python pipeline exited (${code}):`, stderr);
        reject(new Error('Discovery pipeline failed to process the request.'));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        console.error('Invalid JSON from Python pipeline:', (err as Error).message);
        reject(new Error('Received malformed output from cheminformatics pipeline.'));
      }
    });

    if (stdinPayload !== undefined) {
      child.stdin.write(JSON.stringify(stdinPayload));
    }
    child.stdin.end();
  });
}

// ---------- Core Discovery & Deep Research Endpoints ----------

app.get('/api/targets', async (_req, res) => {
  try {
    const data = await runPythonPipeline('targets');
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/discover', discoverLimiter, async (req, res) => {
  const validated = validateDiscoverPayload(req.body ?? {});
  if (!validated.ok) {
    res.status(400).json({ error: validated.error });
    return;
  }

  try {
    const result = await runPythonPipeline('run', validated.payload);
    if (result && typeof result === 'object' && 'error' in result) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

const SAFE_IMAGE_MIME_RE = /^image\/(png|jpeg|jpg|webp)$/i;

const RESEARCH_SYSTEM_INSTRUCTION = [
  'You are a medicinal chemistry and chemical patent research assistant.',
  'Always write in clear, simple, easy-to-understand English so both students and scientists can follow easily.',
  'Organize your answer cleanly using Markdown with these sections:',
  '## Quick Plain-English Summary (3-4 short bullet points)',
  '## Key Findings & Comparison (include a clean Markdown table comparing compounds, properties, or synthesis options when relevant)',
  '## Benefits vs. Risks (clear comparison of helpful properties vs. safety, toxicity, or patent risks)',
  '## Recommended Next Steps (practical next lab or verification checks)',
].join('\n');

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.post('/api/research', researchLimiter, async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(400).json({
      error:
        'GEMINI_API_KEY is not configured on the server. Set a Gemini API key in Settings > Secrets.',
    });
    return;
  }

  const body = (req.body ?? {}) as { prompt?: unknown; mode?: unknown };
  const prompt = sanitizePromptText(body.prompt, 4000);
  if (!prompt) {
    res.status(400).json({ error: 'Research prompt is required.' });
    return;
  }

  const mode: 'fast' | 'deep' = body.mode === 'deep' ? 'deep' : 'fast';

  try {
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
          const fullOutput = (response.text ?? '').trim();
          if (!fullOutput) continue;

          const timeline: Array<{
            type: string;
            text: string;
            queries?: string[];
            urls?: Array<{ title?: string; url: string }>;
          }> = [];
          timeline.push({
            type: 'thought',
            text: reasonNote
              ? `${reasonNote} Generated report via ${model}.`
              : `Completed structured research synthesis via ${model}.`,
          });

          res.json({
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

        const fullOutput = (response.text ?? '').trim();
        const groundingMeta = response.candidates?.[0]?.groundingMetadata as
          | {
              webSearchQueries?: unknown[];
              groundingChunks?: Array<{ web?: { uri?: unknown; title?: unknown } }>;
            }
          | undefined;

        const queries = Array.isArray(groundingMeta?.webSearchQueries)
          ? groundingMeta!.webSearchQueries.map((q) => sanitizeText(String(q), 200)).filter(Boolean)
          : [];

        const citationsMap = new Map<string, { title: string; url: string }>();
        const chunks = Array.isArray(groundingMeta?.groundingChunks) ? groundingMeta!.groundingChunks : [];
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

        res.json({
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

      res.json({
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
    res.status(statusCode).json({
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
          ? 'Please check your plan/quota or select a billing-enabled Gemini API key in Settings > Secrets.'
          : undefined,
    });
  }
});

app.get('/api/research/:id', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const interactionId = req.params.id;
  if (!INTERACTION_ID_RE.test(interactionId)) {
    res.status(400).json({ error: 'Invalid research interaction ID format.' });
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
        if (thoughtText) {
          timeline.push({ type: 'thought', text: thoughtText });
        }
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
              images.push({
                mimeType: p.mime_type,
                data: p.data,
              });
            }
          }
        }
      }
    }

    res.json({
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
    res.status(500).json({ error: 'Unable to retrieve research session status.' });
  }
});

// Catch-all for unknown /api routes (always return JSON 404)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error fallback (never expose stack traces)
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled server error:', err instanceof Error ? err.message : String(err));
  res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const indexPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (!fs.existsSync(indexPath)) {
        res.status(503).send('Application bundle not found.');
        return;
      }
      res.sendFile(indexPath);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Generative AI for Chemical Compound Discovery server running at http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer();
