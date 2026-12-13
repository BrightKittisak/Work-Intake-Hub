import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const apiDir = path.resolve(rootDir, 'api');
const distDir = path.resolve(rootDir, 'dist');
const vercelOutDir = path.resolve(rootDir, '.vercel/output');
const vercelStaticDir = path.join(vercelOutDir, 'static');
const vercelFuncDir = path.join(vercelOutDir, 'functions/api/index.func');

fs.mkdirSync(apiDir, { recursive: true });

const staleMjsPath = path.join(apiDir, 'index.mjs');
if (fs.existsSync(staleMjsPath)) {
  fs.rmSync(staleMjsPath, { force: true });
}

// 1. Standard ESM bundle in api/index.js (works for local inspection and standard Node/Vercel scanning)
await esbuild.build({
  entryPoints: [path.resolve(rootDir, 'server/vercelHandler.ts')],
  outfile: path.join(apiDir, 'index.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  packages: 'external',
  sourcemap: false,
  logLevel: 'info',
});

// 2. Vercel Build Output API v3 (.vercel/output) so Vercel ALWAYS deploys both static Vite assets and /api/index.func
fs.rmSync(vercelOutDir, { recursive: true, force: true });
fs.mkdirSync(vercelStaticDir, { recursive: true });
fs.mkdirSync(vercelFuncDir, { recursive: true });

if (fs.existsSync(distDir)) {
  fs.cpSync(distDir, vercelStaticDir, { recursive: true, force: true });
}

await esbuild.build({
  entryPoints: [path.resolve(rootDir, 'server/vercelHandler.ts')],
  outfile: path.join(vercelFuncDir, 'handler.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: false,
  logLevel: 'info',
});

fs.writeFileSync(
  path.join(vercelFuncDir, 'index.cjs'),
  [
    'const mod = require("./handler.cjs");',
    'const handler = typeof mod === "function" ? mod : mod.default;',
    'module.exports = handler;',
    'module.exports.default = handler;',
    '',
  ].join('\n'),
  'utf8',
);

const vercelNodeRuntime = process.env.VERCEL_NODE_RUNTIME || 'nodejs26.x';
fs.writeFileSync(
  path.join(vercelFuncDir, '.vc-config.json'),
  JSON.stringify(
    {
      runtime: vercelNodeRuntime,
      handler: 'index.cjs',
      launcherType: 'Nodejs',
      maxDuration: 30,
    },
    null,
    2,
  ) + '\n',
  'utf8',
);

fs.writeFileSync(
  path.join(vercelOutDir, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        {
          src: '^/api/(.*)$',
          dest: '/api/index?__vercel_path=$1',
        },
        {
          src: '^/api/?$',
          dest: '/api/index',
        },
        {
          handle: 'filesystem',
        },
        {
          src: '^/((?!api(?:/|$)).*)$',
          dest: '/index.html',
        },
      ],
    },
    null,
    2,
  ) + '\n',
  'utf8',
);
