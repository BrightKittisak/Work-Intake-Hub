import 'dotenv/config';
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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
