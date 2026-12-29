import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { GoogleGenAI } from '@google/genai';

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

function createGeminiClient(apiKey: string, apiVersion?: 'v1' | 'v1beta'): GoogleGenAI {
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

function extractInteractionResult(interaction: unknown): {
  fullOutput: string;
  citations: Array<{ title: string; url: string }>;
  images: Array<{ mimeType: string; data: string }>;
} {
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
          images.push({
            mimeType: p.mime_type,
            data: p.data,
          });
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

            res.json({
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
            const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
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

        res.json({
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
          res.status(502).json({ error: 'Received an empty response from Gemini. Please try again.' });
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
      const ok = await runStandardGeminiSynthesis();
      if (!ok) {
        res.status(502).json({ error: 'Received an empty response from Gemini. Please try again.' });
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
    res.status(statusCode).json({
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
    const ai = createGeminiClient(apiKey, 'v1beta');
    const interaction = await ai.interactions.get(interactionId);
    const { fullOutput, citations, images } = extractInteractionResult(interaction);

    res.json({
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
