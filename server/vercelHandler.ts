import 'dotenv/config';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app';
import { defaultStore } from './store';

type ExpressCallable = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
) => void;

let appInitPromise: Promise<ExpressCallable> | null = null;

async function getInitializedApp(): Promise<ExpressCallable> {
  if (!appInitPromise) {
    appInitPromise = (async () => {
      await defaultStore.initMongoIfConfigured();
      await defaultStore.enforcePdpaRetention().catch(() => {});
      const { app } = createApp({ store: defaultStore });
      return app as unknown as ExpressCallable;
    })().catch((err) => {
      appInitPromise = null;
      throw err;
    });
  }
  return appInitPromise;
}

export function normalizeVercelRequestUrl(
  rawUrl: string | undefined,
  headers: IncomingMessage['headers'] = {},
): string {
  const safeRawUrl = rawUrl && rawUrl.startsWith('/') ? rawUrl : `/${rawUrl ?? ''}`;
  const parsed = new URL(safeRawUrl, 'http://localhost');
  const vercelPath = parsed.searchParams.get('__vercel_path');

  if (vercelPath !== null) {
    parsed.searchParams.delete('__vercel_path');
    const cleanedSubpath = vercelPath.replace(/^\/+/, '');
    const search = parsed.searchParams.toString();
    return `/api${cleanedSubpath ? `/${cleanedSubpath}` : ''}${search ? `?${search}` : ''}`;
  }

  if (parsed.pathname === '/api/index' || parsed.pathname === '/api/index.js') {
    const rawForwarded = headers['x-forwarded-uri'] ?? headers['x-rewrite-url'];
    const forwardedUri = Array.isArray(rawForwarded) ? rawForwarded[0] : rawForwarded;
    if (typeof forwardedUri === 'string' && forwardedUri.startsWith('/api')) {
      return forwardedUri;
    }
    const search = parsed.searchParams.toString();
    return `/api${search ? `?${search}` : ''}`;
  }

  return safeRawUrl;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let app: ExpressCallable;
  try {
    app = await getInitializedApp();
  } catch {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: 'ไม่สามารถเริ่มต้นบริการฐานข้อมูลของระบบได้ กรุณาตรวจสอบค่าเชื่อมต่อใน Environment Variables',
        code: 'SERVICE_UNAVAILABLE',
      }),
    );
    return;
  }

  req.url = normalizeVercelRequestUrl(req.url, req.headers);
  const method = (req.method ?? 'GET').toUpperCase();

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once('finish', done);
    res.once('close', done);
    res.once('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    app(req, res, (err?: unknown) => {
      if (err && !settled) {
        settled = true;
        reject(err);
      } else {
        done();
      }
    });
  });

  // Flush queued MongoDB mutations before Vercel freezes the Serverless execution context
  if (method !== 'GET' && method !== 'HEAD') {
    await defaultStore.flushPersistence();
  }
}
