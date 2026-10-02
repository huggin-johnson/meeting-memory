import { spawn } from 'child_process';
import http from 'http';
import esbuild from 'esbuild';
import electronPath from 'electron';

const PORT = process.env.VITE_DEV_SERVER_PORT || 5173;

async function waitForViteServer() {
  return new Promise((resolve) => {
    const check = () => {
      http
        .get(`http://localhost:${PORT}`, (res) => {
          if (res.statusCode === 200 || res.statusCode === 304) {
            resolve(true);
          } else {
            setTimeout(check, 300);
          }
        })
        .on('error', () => {
          setTimeout(check, 300);
        });
    };
    check();
  });
}

async function buildMainAndPreload() {
  await esbuild.build({
    entryPoints: ['src/main/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    external: ['electron'],
    outfile: 'dist/main/index.js',
    sourcemap: true,
  });

  await esbuild.build({
    entryPoints: ['src/preload/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    external: ['electron'],
    outfile: 'dist/preload/index.js',
    sourcemap: true,
  });
}

async function start() {
  // eslint-disable-next-line no-console
  console.log('[Dev] Waiting for Vite renderer server...');
  await waitForViteServer();
  // eslint-disable-next-line no-console
  console.log('[Dev] Vite renderer is ready. Compiling Electron main and preload...');
  await buildMainAndPreload();

  // eslint-disable-next-line no-console
  console.log('[Dev] Launching Electron HUD...');
  const childEnv = { ...process.env, NODE_ENV: 'development' };
  delete childEnv.ELECTRON_RUN_AS_NODE;

  const child = spawn(electronPath, ['.'], {
    stdio: 'inherit',
    env: childEnv,
  });

  child.on('close', (code) => {
    process.exit(code || 0);
  });
}

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[Dev] Error starting dev-main:', err);
  process.exit(1);
});
