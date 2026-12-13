import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_IMAGE_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4']);
const ALLOWED_VIDEO_DURATIONS = new Set(['4s', '5s', '6s', '8s', '10s']);

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      message:
        'Gemini API key permission denied or invalid. Please select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message:
        'Quota exceeded for this model. Check your billing-enabled API key in Settings > Secrets.',
    };
  }
  return { status, message: raw || 'AI generation failed.' };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '15mb' }));

  app.post('/api/ai/generate-image', async (req, res) => {
    try {
      const {
        prompt,
        aspectRatio = '1:1',
        quality = 'standard',
        referenceImageBase64,
        referenceMimeType,
      } = req.body ?? {};

      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Please enter a visual prompt.' });
        return;
      }

      const ai = createAiClient();
      const model =
        quality === 'hd' ? 'gemini-nano-banana-3' : 'gemini-3.1-flash-lite-image';
      const safeRatio = ALLOWED_IMAGE_RATIOS.has(aspectRatio) ? aspectRatio : '1:1';

      const parts: Array<
        | { text: string }
        | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (
        typeof referenceImageBase64 === 'string' &&
        referenceImageBase64.length > 0
      ) {
        parts.push({
          inlineData: {
            data: referenceImageBase64,
            mimeType:
              typeof referenceMimeType === 'string' && referenceMimeType
                ? referenceMimeType
                : 'image/png',
          },
        });
      }

      parts.push({ text: prompt.trim() });

      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: safeRatio,
            ...(quality === 'hd' ? { imageSize: '1K' } : {}),
          },
        },
      });

      let imageDataUrl = '';
      let note = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          note += part.text;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({
          error: note || 'The model did not return an image. Try refining your prompt.',
        });
        return;
      }

      res.json({ imageDataUrl, note, model });
    } catch (err) {
      const info = extractApiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/generate-video', async (req, res) => {
    try {
      const {
        prompt,
        aspectRatio = '16:9',
        duration = '6s',
        referenceImageBase64,
        referenceMimeType,
      } = req.body ?? {};

      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Please enter a video scene prompt.' });
        return;
      }

      const ai = createAiClient();
      const safeRatio = aspectRatio === '9:16' ? '9:16' : '16:9';
      const safeDuration = ALLOWED_VIDEO_DURATIONS.has(duration) ? duration : '6s';

      const input =
        typeof referenceImageBase64 === 'string' && referenceImageBase64.length > 0
          ? [
              {
                type: 'image' as const,
                mime_type:
                  typeof referenceMimeType === 'string' && referenceMimeType
                    ? referenceMimeType
                    : 'image/png',
                data: referenceImageBase64,
              },
              {
                type: 'text' as const,
                text: prompt.trim(),
              },
            ]
          : prompt.trim();

      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: safeRatio,
            duration: safeDuration,
            resolution: '720p',
          },
        },
        { timeout: 300000 }
      );

      const videoPart = interaction.output_video;
      if (videoPart?.data) {
        const mime = videoPart.mime_type || 'video/mp4';
        res.json({
          videoDataUrl: `data:${mime};base64,${videoPart.data}`,
          mimeType: mime,
          model: 'gemini-omni-1.2-flash',
        });
        return;
      }

      if (videoPart?.uri) {
        res.json({
          videoUri: videoPart.uri,
          mimeType: videoPart.mime_type || 'video/mp4',
          model: 'gemini-omni-1.2-flash',
        });
        return;
      }

      res.status(502).json({
        error: 'Video generation completed without a video payload. Try another prompt.',
      });
    } catch (err) {
      const info = extractApiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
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
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Magic Blue server running on http://localhost:${PORT}`);
  });
}

void startServer();
