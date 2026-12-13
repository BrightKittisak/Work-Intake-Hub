import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const apiDir = path.resolve(rootDir, 'api');
fs.mkdirSync(apiDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.resolve(rootDir, 'server/vercelHandler.ts')],
  outfile: path.join(apiDir, 'index.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  sourcemap: false,
  logLevel: 'info',
});
