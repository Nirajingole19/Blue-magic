import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_IMAGE_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4']);
const ALLOWED_VIDEO_DURATIONS = new Set(['4s', '5s', '6s', '8s', '10s']);

const CHAT_UPLOAD_ROOT = path.resolve(__dirname, 'uploads', 'chat');
fs.mkdirSync(CHAT_UPLOAD_ROOT, { recursive: true });

// Load firebase projectId safely without touching IAM-restricted services
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
try {
  const rawCfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
    projectId?: string;
  };
  if (rawCfg.projectId && rawCfg.projectId !== 'remixed-project-id') {
    firebaseProjectId = rawCfg.projectId;
  }
} catch {
  firebaseProjectId = '';
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

async function verifyBearerUser(req: express.Request): Promise<{
  uid: string;
  emailVerified: boolean;
} | null> {
  if (!adminApp) return null;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    return {
      uid: decoded.uid,
      emailVerified: Boolean(decoded.email_verified),
    };
  } catch {
    return null;
  }
}

interface AllowedMimeSpec {
  ext: string;
  category: 'image' | 'video' | 'audio' | 'file';
  maxBytes: number;
}

const ALLOWED_CHAT_MIMES: Record<string, AllowedMimeSpec> = {
  'image/jpeg': { ext: 'jpg', category: 'image', maxBytes: 8 * 1024 * 1024 },
  'image/jpg': { ext: 'jpg', category: 'image', maxBytes: 8 * 1024 * 1024 },
  'image/png': { ext: 'png', category: 'image', maxBytes: 8 * 1024 * 1024 },
  'image/webp': { ext: 'webp', category: 'image', maxBytes: 8 * 1024 * 1024 },
  'image/gif': { ext: 'gif', category: 'image', maxBytes: 8 * 1024 * 1024 },
  'video/mp4': { ext: 'mp4', category: 'video', maxBytes: 25 * 1024 * 1024 },
  'video/webm': { ext: 'webm', category: 'video', maxBytes: 25 * 1024 * 1024 },
  'video/quicktime': { ext: 'mov', category: 'video', maxBytes: 25 * 1024 * 1024 },
  'audio/webm': { ext: 'webm', category: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/ogg': { ext: 'ogg', category: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/mp4': { ext: 'm4a', category: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/mpeg': { ext: 'mp3', category: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/wav': { ext: 'wav', category: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/x-wav': { ext: 'wav', category: 'audio', maxBytes: 10 * 1024 * 1024 },
  'application/pdf': { ext: 'pdf', category: 'file', maxBytes: 10 * 1024 * 1024 },
  'text/plain': { ext: 'txt', category: 'file', maxBytes: 5 * 1024 * 1024 },
  'text/csv': { ext: 'csv', category: 'file', maxBytes: 5 * 1024 * 1024 },
  'application/zip': { ext: 'zip', category: 'file', maxBytes: 10 * 1024 * 1024 },
  'application/msword': { ext: 'doc', category: 'file', maxBytes: 10 * 1024 * 1024 },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    category: 'file',
    maxBytes: 10 * 1024 * 1024,
  },
};

const EXT_TO_SERVE_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function matchesMagicSignature(buf: Buffer, mime: string): boolean {
  if (buf.length < 4) return mime === 'text/plain' || mime === 'text/csv';
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/gif') {
    return buf.subarray(0, 4).toString('ascii') === 'GIF8';
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (
    mime === 'application/zip' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return buf[0] === 0x50 && buf[1] === 0x4b;
  }
  return true;
}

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

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function fetchGifFeed(mode: 'trending' | 'search', queryText: string, limitCount: number) {
  const giphyKey = (process.env.GIPHY_API_KEY || '').trim();
  const tenorKey = (process.env.TENOR_API_KEY || '').trim();

  if (giphyKey) {
    const endpoint =
      mode === 'search'
        ? 'https://api.giphy.com/v1/gifs/search'
        : 'https://api.giphy.com/v1/gifs/trending';
    const url = new URL(endpoint);
    url.searchParams.set('api_key', giphyKey);
    url.searchParams.set('limit', String(limitCount));
    url.searchParams.set('rating', 'pg-13');
    if (mode === 'search') url.searchParams.set('q', queryText);

    const upstream = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      throw new Error(`GIPHY upstream error (${upstream.status})`);
    }
    const payload = (await upstream.json()) as {
      data?: Array<{
        id?: string;
        title?: string;
        images?: {
          fixed_width?: { url?: string; width?: string; height?: string };
          downsized_medium?: { url?: string; width?: string; height?: string };
          original?: { url?: string; width?: string; height?: string };
        };
      }>;
    };

    const gifs = (payload.data || [])
      .map((item) => {
        const preview = item.images?.fixed_width?.url;
        const full = item.images?.downsized_medium?.url || item.images?.original?.url || preview;
        if (!isSafeHttpsUrl(preview) || !isSafeHttpsUrl(full)) return null;
        return {
          id: String(item.id || crypto.randomUUID()),
          title: String(item.title || 'GIF').slice(0, 80),
          previewUrl: preview,
          url: full,
          width: Number(item.images?.fixed_width?.width) || 200,
          height: Number(item.images?.fixed_width?.height) || 200,
        };
      })
      .filter(Boolean);

    return { configured: true, provider: 'giphy' as const, gifs };
  }

  if (tenorKey) {
    const endpoint =
      mode === 'search'
        ? 'https://tenor.googleapis.com/v2/search'
        : 'https://tenor.googleapis.com/v2/featured';
    const url = new URL(endpoint);
    url.searchParams.set('key', tenorKey);
    url.searchParams.set('limit', String(limitCount));
    url.searchParams.set('contentfilter', 'medium');
    url.searchParams.set('media_filter', 'gif,tinygif');
    if (mode === 'search') url.searchParams.set('q', queryText);

    const upstream = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      throw new Error(`Tenor upstream error (${upstream.status})`);
    }
    const payload = (await upstream.json()) as {
      results?: Array<{
        id?: string;
        content_description?: string;
        media_formats?: {
          tinygif?: { url?: string; dims?: number[] };
          gif?: { url?: string; dims?: number[] };
        };
      }>;
    };

    const gifs = (payload.results || [])
      .map((item) => {
        const preview = item.media_formats?.tinygif?.url || item.media_formats?.gif?.url;
        const full = item.media_formats?.gif?.url || preview;
        if (!isSafeHttpsUrl(preview) || !isSafeHttpsUrl(full)) return null;
        const dims = item.media_formats?.tinygif?.dims || [200, 200];
        return {
          id: String(item.id || crypto.randomUUID()),
          title: String(item.content_description || 'GIF').slice(0, 80),
          previewUrl: preview,
          url: full,
          width: Number(dims[0]) || 200,
          height: Number(dims[1]) || 200,
        };
      })
      .filter(Boolean);

    return { configured: true, provider: 'tenor' as const, gifs };
  }

  return {
    configured: false,
    provider: null,
    gifs: [],
    message:
      'Add GIPHY_API_KEY or TENOR_API_KEY in Settings > Secrets to enable live GIF search.',
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Binary chat media upload route (mounted before express.json so raw bytes stay intact)
  app.post(
    '/api/messages/upload',
    express.raw({ limit: '26mb', type: () => true }),
    async (req, res) => {
      try {
        const user = await verifyBearerUser(req);
        if (!user) {
          res.status(401).json({ error: 'Authentication required to upload media.' });
          return;
        }
        if (!user.emailVerified) {
          res.status(403).json({ error: 'Verified account required to upload media.' });
          return;
        }

        const conversationId = String(req.query.conversationId || '').trim();
        if (!/^[a-zA-Z0-9_-]{3,128}$/.test(conversationId)) {
          res.status(400).json({ error: 'Invalid conversation identifier.' });
          return;
        }

        const segments = conversationId.split('__');
        if (segments.length !== 2 || !segments.includes(user.uid)) {
          res.status(403).json({ error: 'You are not a participant in this conversation.' });
          return;
        }

        const rawContentType = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const spec = ALLOWED_CHAT_MIMES[rawContentType];
        if (!spec) {
          res.status(415).json({
            error:
              'Unsupported file type. Allowed: JPG, PNG, WebP, GIF, MP4, WebM, MOV, voice audio, PDF, TXT, CSV, ZIP, DOC/DOCX.',
          });
          return;
        }

        const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (bodyBuf.length === 0) {
          res.status(400).json({ error: 'Uploaded file is empty.' });
          return;
        }
        if (bodyBuf.length > spec.maxBytes) {
          const mb = Math.round(spec.maxBytes / (1024 * 1024));
          res.status(413).json({
            error: `File exceeds the ${mb} MB size limit for ${spec.category} attachments.`,
          });
          return;
        }

        if (!matchesMagicSignature(bodyBuf, rawContentType)) {
          res.status(400).json({ error: 'File contents do not match the declared file type.' });
          return;
        }

        const rawNameHeader = String(req.query.filename || 'attachment').slice(0, 120);
        const safeOriginalName =
          rawNameHeader.replace(/[^a-zA-Z0-9._ -]/g, '_').trim() || `attachment.${spec.ext}`;

        const convDir = path.resolve(CHAT_UPLOAD_ROOT, conversationId);
        if (!convDir.startsWith(CHAT_UPLOAD_ROOT + path.sep)) {
          res.status(400).json({ error: 'Invalid storage path.' });
          return;
        }
        await fs.promises.mkdir(convDir, { recursive: true });

        const opaqueFileName = `${crypto.randomBytes(24).toString('hex')}.${spec.ext}`;
        const destPath = path.resolve(convDir, opaqueFileName);
        if (!destPath.startsWith(convDir + path.sep)) {
          res.status(400).json({ error: 'Invalid destination path.' });
          return;
        }

        await fs.promises.writeFile(destPath, bodyBuf, { flag: 'wx' });

        res.json({
          url: `/api/messages/media/${encodeURIComponent(conversationId)}/${encodeURIComponent(opaqueFileName)}`,
          name: safeOriginalName,
          mimeType: rawContentType,
          size: bodyBuf.length,
          category: spec.category,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.get('/api/messages/media/:conversationId/:fileName', async (req, res) => {
    try {
      const conversationId = String(req.params.conversationId || '');
      const fileName = String(req.params.fileName || '');
      if (
        !/^[a-zA-Z0-9_-]{3,128}$/.test(conversationId) ||
        !/^[a-f0-9]{48}\.[a-z0-9]{2,5}$/.test(fileName)
      ) {
        res.status(400).send('Invalid media path');
        return;
      }

      const convDir = path.resolve(CHAT_UPLOAD_ROOT, conversationId);
      const targetPath = path.resolve(convDir, fileName);
      if (
        !convDir.startsWith(CHAT_UPLOAD_ROOT + path.sep) ||
        !targetPath.startsWith(convDir + path.sep)
      ) {
        res.status(403).send('Forbidden');
        return;
      }

      if (!fs.existsSync(targetPath)) {
        res.status(404).send('Not found');
        return;
      }

      const ext = fileName.split('.').pop()?.toLowerCase() || '';
      const serveMime = EXT_TO_SERVE_MIME[ext] || 'application/octet-stream';
      const isInlineMedia =
        serveMime.startsWith('image/') ||
        serveMime.startsWith('video/') ||
        serveMime.startsWith('audio/');

      res.setHeader('Content-Type', serveMime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      if (!isInlineMedia) {
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      }

      res.sendFile(targetPath);
    } catch {
      res.status(500).send('Failed to read media');
    }
  });

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/gifs/trending', async (req, res) => {
    try {
      const limitCount = Math.min(24, Math.max(1, Number(req.query.limit) || 18));
      const result = await fetchGifFeed('trending', '', limitCount);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load trending GIFs.';
      res.status(502).json({ error: msg, configured: true, gifs: [] });
    }
  });

  app.get('/api/gifs/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 100);
      const limitCount = Math.min(24, Math.max(1, Number(req.query.limit) || 18));
      const result = await fetchGifFeed(q ? 'search' : 'trending', q, limitCount);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to search GIFs.';
      res.status(502).json({ error: msg, configured: true, gifs: [] });
    }
  });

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
