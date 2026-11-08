import type { Server } from 'node:http';

type Closable = { close: () => unknown };

type GracefulShutdownOptions = {
  server: Server;
  db: Closable;
  /** Force-close open connections after this delay (Docker sends SIGKILL after 10s by default). */
  timeoutMs?: number;
  exit?: (code: number) => void;
  log?: (message: string) => void;
  signals?: readonly NodeJS.Signals[];
};

/**
 * Stops accepting connections, lets in-flight requests finish, then closes SQLite so the WAL is
 * checkpointed. Needed because Node running as PID 1 in a container ignores SIGTERM by default.
 */
export function installGracefulShutdown({
  server,
  db,
  timeoutMs = 8_000,
  exit = (code) => process.exit(code),
  log = (message) => console.log(message),
  signals = ['SIGTERM', 'SIGINT'],
}: GracefulShutdownOptions): (signal: NodeJS.Signals) => void {
  let shuttingDown = false;
  let finished = false;

  function finish(code: number) {
    // Both the close callback and the force timer can arrive; close SQLite exactly once.
    if (finished) return;
    finished = true;
    try {
      db.close();
    } catch (error) {
      log(`[server] database close failed: ${String(error)}`);
      code = 1;
    }
    exit(code);
  }

  function shutdown(signal: NodeJS.Signals) {
    if (shuttingDown) return;
    shuttingDown = true;
    log(`[server] ${signal} received, shutting down`);

    // Keep-alive sockets that go idle after an in-flight response would otherwise hold close()
    // open until their own keep-alive timeout, so keep closing idle sockets while draining.
    const idleSweep = setInterval(() => server.closeIdleConnections(), 100);
    idleSweep.unref();
    const forceTimer = setTimeout(() => {
      clearInterval(idleSweep);
      server.closeAllConnections();
      finish(0);
    }, timeoutMs);
    forceTimer.unref();

    server.close(() => {
      clearInterval(idleSweep);
      clearTimeout(forceTimer);
      finish(0);
    });
    server.closeIdleConnections();
  }

  for (const signal of signals) process.once(signal, shutdown);
  return shutdown;
}
