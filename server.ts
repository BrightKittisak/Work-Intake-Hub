import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';

const PORT = Number(process.env.PORT ?? 3000);
const RETENTION_INTERVAL_MS = 6 * 60 * 60 * 1000;

async function startServer() {
  const { register } = await import('tsx/esm/api');
  register();

  const [{ createApp }, { defaultStore }] = await Promise.all([
    import('./server/app'),
    import('./server/store'),
  ]);

  await defaultStore.initMongoIfConfigured();
  await defaultStore.enforcePdpaRetention();

  const retentionTimer = setInterval(() => {
    void defaultStore.enforcePdpaRetention();
  }, RETENTION_INTERVAL_MS);
  retentionTimer.unref();

  const { app } = createApp({ store: defaultStore });
  console.log(`Storage mode: ${defaultStore.getDbMode()}`);

  const distDir = path.resolve(process.cwd(), 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (hasBuiltDist && process.env.npm_lifecycle_event !== 'dev');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT} (mode=${isProd ? 'production' : 'development'})`);
  });

  const shutdown = async () => {
    server.close();
    await defaultStore.closePersistence().catch(() => {});
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
