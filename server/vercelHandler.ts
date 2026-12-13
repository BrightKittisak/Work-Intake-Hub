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

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getInitializedApp();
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
