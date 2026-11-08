import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import multer from 'multer';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { apiNotFound, errorHandler, sendSpaShell, staticAssetOptions } from '../server/middleware/httpBoundary.js';

let server: Server;
let baseUrl: string;
let distDir: string;

beforeAll(async () => {
  // A hidden parent directory must not stop the shell or assets from being served.
  distDir = mkdtempSync(join(tmpdir(), '.discographic-dist-'));
  mkdirSync(join(distDir, 'assets'));
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><div id="root"></div>');
  writeFileSync(join(distDir, 'assets', 'index-BuMBPp2Q.js'), 'console.log(1);');
  writeFileSync(join(distDir, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');

  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 } });
  const app = express();
  // Same order as server/index.ts: locale first, so parser errors can be translated.
  app.use((req, _res, next) => { req.t = (key) => key; next(); });
  app.use(express.json({ limit: '1kb' }));
  app.post('/api/echo', (req, res) => { res.json({ body: req.body }); });
  app.post('/api/upload', upload.single('file'), (_req, res) => { res.json({ ok: true }); });
  app.get('/api/boom', () => { throw new Error('boom'); });
  app.use('/api', apiNotFound);
  app.use(express.static(distDir, staticAssetOptions));
  app.use('/assets', (_req, res) => { res.sendStatus(404); });
  app.get('/{*splat}', sendSpaShell(distDir));
  app.use(errorHandler);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Could not bind test server');
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  rmSync(distDir, { recursive: true, force: true });
});

describe('HTTP boundary', () => {
  it('answers unknown API routes with JSON 404 instead of the SPA shell', async () => {
    for (const method of ['GET', 'POST', 'DELETE']) {
      const response = await fetch(`${baseUrl}/api/does-not-exist`, { method });
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(await response.json()).toEqual({ error: 'backend.server.notFound' });
    }
  });

  it('keeps client-side routes on the SPA shell and forces revalidation', async () => {
    const response = await fetch(`${baseUrl}/collection?genre=Jazz`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toContain('id="root"');
  });

  it('serves the root through the revalidated shell rather than a cached static index', async () => {
    const response = await fetch(`${baseUrl}/`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-cache');
  });

  it('caches content-hashed assets immutably and revalidates unhashed public files', async () => {
    const hashed = await fetch(`${baseUrl}/assets/index-BuMBPp2Q.js`);
    expect(hashed.status).toBe(200);
    expect(hashed.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const plain = await fetch(`${baseUrl}/favicon.svg`);
    expect(plain.status).toBe(200);
    expect(plain.headers.get('cache-control')).toBe('no-cache');
  });

  it('returns 404 for a missing build asset instead of HTML the browser cannot execute', async () => {
    const response = await fetch(`${baseUrl}/assets/Dashboard-missing1.js`);
    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).not.toContain('text/html');
  });

  it('reports malformed JSON as a localized 400 without parser internals', async () => {
    const response = await fetch(`${baseUrl}/api/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad',
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'backend.server.invalidJson' });
  });

  it('reports oversized JSON bodies as 413', async () => {
    const response = await fetch(`${baseUrl}/api/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 'x'.repeat(4096) }),
    });
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'backend.server.payloadTooLarge' });
  });

  it('reports uploads over the file limit as 413', async () => {
    const form = new FormData();
    form.append('file', new Blob(['0123456789abcdef']), 'big.csv');
    const response = await fetch(`${baseUrl}/api/upload`, { method: 'POST', body: form });
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'backend.server.payloadTooLarge' });
  });

  it('still answers in JSON when an error happens before the locale is resolved', async () => {
    const bare = express();
    bare.use(express.json());
    bare.post('/x', (_req, res) => { res.json({}); });
    bare.use(errorHandler);
    const bareServer = await new Promise<Server>((resolve) => { const s = bare.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
      const address = bareServer.address();
      if (!address || typeof address === 'string') throw new Error('Could not bind test server');
      const response = await fetch(`http://127.0.0.1:${address.port}/x`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en' },
        body: '{bad',
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'The request body is not valid JSON' });
    } finally {
      await new Promise<void>((resolve) => bareServer.close(() => resolve()));
    }
  });

  it('keeps unexpected failures as 500 and logs them', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await fetch(`${baseUrl}/api/boom`);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'boom' });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
