/**
 * Starts the website (Next.js) and the game server (Socket.IO) on one port.
 *   npm run dev    -> development, with hot reload
 *   npm start      -> production (run npm run build first)
 */
import { createServer } from 'node:http';
import { parse } from 'node:url';

const dev = process.argv.includes('--dev');
if (!dev) (process.env as Record<string, string>).NODE_ENV = 'production';

async function main() {
  const { default: next } = await import('next');
  const { dbReady } = await import('@/lib/server/db');
  const { loadTranslations } = await import('@/lib/server/settings');
  const { attachRealtime } = await import('./realtime');

  const port = Number(process.env.PORT ?? 3000);
  const hostname = process.env.HOST ?? 'localhost';
  const app = next({ dev, hostname, port, turbopack: dev });
  await app.prepare();
  await dbReady();
  await loadTranslations();
  // Shows whether apps/web/.env.local was read (it is easy to save it with the wrong name or encoding on Windows).
  const admins = (process.env.ADMIN_EMAILS ?? '').split(',').filter((e) => e.trim()).length;
  console.log(admins ? `  ADMIN_EMAILS: ${admins} email(s)` : '  ADMIN_EMAILS is not set (apps/web/.env.local)');

  const handle = app.getRequestHandler();
  const upgrade = app.getUpgradeHandler();
  const { SSO_URL } = await import('@/lib/server/env');
  // Only this site and the shared admin on web.if.ua may show these pages in a frame.
  const frameAncestors = `frame-ancestors 'self' ${SSO_URL}`;
  const server = createServer((req, res) => {
    res.setHeader('Content-Security-Policy', frameAncestors);
    void handle(req, res, parse(req.url ?? '/', true));
  });
  server.on('upgrade', (req, socket, head) => {
    // Socket.IO handles its own path; everything else (hot reload) goes to Next.js.
    if (!req.url?.startsWith('/socket.io/')) void upgrade(req, socket, head);
  });
  await attachRealtime(server);
  if (process.env.BACKUP_DIR) {
    const { startBackups } = await import('@/lib/server/backup');
    startBackups(process.env.BACKUP_DIR);
  }
  // LISTEN_HOST=127.0.0.1 on a server behind a reverse proxy, so the port is not reachable from outside.
  server.listen(port, process.env.LISTEN_HOST || undefined, () => {
    console.log(`\n  UNO Online ${dev ? '(development)' : ''} → http://${hostname}:${port}\n`);
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
