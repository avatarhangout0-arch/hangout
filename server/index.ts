import { readFileSync } from 'node:fs';

import { startServer } from './app';

/**
 * Minimal `.env` reader: no dependency, and real environment variables always
 * win. Expo loads `.env` itself for `EXPO_PUBLIC_*`; the server needs the same
 * file for LiveKit keys and the session secret.
 */
function loadDotEnv(file = '.env'): void {
  let contents: string;
  try {
    contents = readFileSync(file, 'utf8');
  } catch {
    return;
  }

  for (const line of contents.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed
      .slice(separator + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

const port = Number(process.env.PORT ?? 8787);
// Loopback unless HOST is set; phones on the same Wi-Fi need HOST=0.0.0.0.
const host = process.env.HOST ?? '127.0.0.1';

startServer({ port, host })
  .then((server) => {
    console.log(`Hangout server listening on http://${host}:${server.port} (PORT=${port})`);
    const shutdown = () => {
      void server.close().then(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })
  .catch((error) => {
    console.error('Failed to start Hangout server', error);
    process.exit(1);
  });
