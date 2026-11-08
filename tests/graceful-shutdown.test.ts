import { createServer, request, type Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installGracefulShutdown } from '../server/gracefulShutdown.js';

let server: Server | null = null;

afterEach(async () => {
  if (server?.listening) await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = null;
});

function listen(handler: Parameters<typeof createServer>[1]): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const created = createServer(handler);
    created.listen(0, '127.0.0.1', () => {
      const address = created.address();
      if (!address || typeof address === 'string') throw new Error('Could not bind test server');
      resolve({ server: created, port: address.port });
    });
  });
}

function get(port: number, agent: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: '/', agent: agent ? undefined : false, headers: { Connection: 'keep-alive' } }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve(body));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('graceful shutdown', () => {
  it('finishes in-flight requests, closes idle keep-alive sockets, then closes the database and exits 0', async () => {
    let releaseRequest: () => void = () => {};
    let markStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const bound = await listen((_req, res) => {
      releaseRequest = () => res.end('done');
      markStarted();
    });
    server = bound.server;

    const db = { close: vi.fn() };
    const exit = vi.fn();
    const shutdown = installGracefulShutdown({ server, db, exit, log: () => {}, signals: [] });

    const inFlight = get(bound.port, true);
    await started;
    shutdown('SIGTERM');
    shutdown('SIGTERM'); // repeated signals are ignored

    expect(db.close).not.toHaveBeenCalled();
    releaseRequest();
    expect(await inFlight).toBe('done');

    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(db.close).toHaveBeenCalledTimes(1);
    expect(server!.listening).toBe(false);
  });

  it('forces remaining connections closed after the timeout', async () => {
    let markStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const bound = await listen(() => { markStarted(); /* never responds */ });
    server = bound.server;
    const db = { close: vi.fn() };
    const exit = vi.fn();
    const shutdown = installGracefulShutdown({ server, db, exit, log: () => {}, signals: [], timeoutMs: 50 });

    const stuck = get(bound.port, false).catch(() => 'closed');
    await started;
    shutdown('SIGINT');

    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0), { timeout: 2000 });
    expect(db.close).toHaveBeenCalledTimes(1);
    expect(await stuck).toBe('closed');
  });

  it('exits 1 when the database cannot be closed', async () => {
    const bound = await listen((_req, res) => res.end());
    server = bound.server;
    const exit = vi.fn();
    const shutdown = installGracefulShutdown({
      server,
      db: { close: () => { throw new Error('busy'); } },
      exit,
      log: () => {},
      signals: [],
    });

    shutdown('SIGTERM');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
  });
});
