import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// speechMetadata and speechConfig require v1beta on @google/genai 3.x
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VOICE_MAP: Record<'male' | 'female', string> = {
  male: 'Charon',
  female: 'Zephyr',
};

// Simple bounded in-memory cache so repeated words/lines play back instantly
const MAX_CACHE_ENTRIES = 300;
const ttsCache = new Map<string, string>();

function setCache(key: string, value: string): void {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsCache.delete(oldestKey);
    }
  }
  ttsCache.set(key, value);
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/tts', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }
      if (rawText.length > 800) {
        res.status(400).json({ error: 'Text exceeds 800 character limit.' });
        return;
      }

      const gender: 'male' | 'female' =
        req.body?.gender === 'male' ? 'male' : 'female';
      const isWord = Boolean(req.body?.isWord);
      const voiceName = VOICE_MAP[gender];
      const cacheKey = `${gender}:${isWord ? 'w' : 's'}:${rawText}`;

      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.json({
          audioBase64: cached,
          mimeType: 'audio/wav',
          voiceName,
          gender,
          cached: true,
        });
        return;
      }

      const style = isWord
        ? 'Warm, full-bodied, crystal-clear standard Mandarin Chinese (Putonghua) pronunciation. Articulate every syllable smoothly and gently at an unhurried, steady pace.'
        : 'Warm, smooth, natural standard Mandarin Chinese (Putonghua) broadcast voice. Speak fluently with rich, full tones, gentle phrasing, and a steady, comfortable pace.';

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawText,
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({
          error: 'Speech synthesis returned empty audio data.',
        });
        return;
      }

      setCache(cacheKey, base64Audio);
      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName,
        gender,
        cached: false,
      });
    } catch (err: unknown) {
      let statusCode = 500;
      let message = 'Speech synthesis service is temporarily unavailable.';

      if (err && typeof err === 'object') {
        const anyErr = err as { status?: number; message?: string };
        if (typeof anyErr.status === 'number' && anyErr.status >= 400 && anyErr.status < 600) {
          statusCode = anyErr.status;
        }
        if (typeof anyErr.message === 'string') {
          try {
            const parsed = JSON.parse(anyErr.message) as {
              error?: { code?: number; message?: string };
            };
            if (parsed?.error?.code) {
              statusCode = parsed.error.code;
            }
            message = parsed?.error?.message || anyErr.message;
          } catch {
            message = anyErr.message;
          }
        }
      }

      if (statusCode === 403 || message.includes('PERMISSION_DENIED')) {
        statusCode = 403;
      } else if (statusCode === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        statusCode = 429;
      }

      res.status(statusCode).json({ error: message, code: statusCode });
    }
  });

  // Ensure unknown /api/* routes return JSON instead of SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 404 });
  });

  // Global JSON error handler for Express middleware errors
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api')) {
        const message = err instanceof Error ? err.message : 'Internal server error.';
        res.status(500).json({ error: message, code: 500 });
        return;
      }
      next(err);
    }
  );

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
