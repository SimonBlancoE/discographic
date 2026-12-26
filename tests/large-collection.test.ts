import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import session from 'express-session';
import { translate } from '../shared/i18n.js';
import { COLLECTION_SIZE, WANTLIST_SIZE, fixturePage } from './fixtures/largeCollection.js';
import type { CollectionResponse } from '../shared/contracts/release.js';
import type { DashboardStats } from '../shared/contracts/dashboardStats.js';

// Only the simulated upstream skips the clock. Separate quota and deadline
// tests exercise the real limiter with fake timers.
vi.mock('../server/middleware/rateLimit.js', async importOriginal => ({
  ...await importOriginal<typeof import('../server/middleware/rateLimit.js')>(),
  createDiscogsRateLimiter: () => async () => {},
}));
vi.mock('ecb-exchange-rates-ts', () => ({
  EcbClient: class { async getRate() { return { rates: new Map([['2026-10-01', 1]]) }; } },
}));

const dataDir = mkdtempSync(join(tmpdir(), 'discographic-large-'));
vi.stubEnv('DISCOGRAPHIC_DATA_DIR', dataDir);
const { default: db, createUser, upsertDiscogsAccount } = await import('../server/db.js');
const userId = createUser('collector', 'unused').id;
upsertDiscogsAccount(userId, 'collector', 'synthetic');
const localFetch = globalThis.fetch;
const requests: string[] = [];
const unexpected: string[] = [];
let server: Server;
let origin: string;

beforeAll(async () => {
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin !== 'https://api.discogs.com' || (init?.method ?? 'GET') !== 'GET') {
      unexpected.push(url.pathname);
      throw new Error('Unexpected request');
    }
    const path = url.pathname.replace('/users/collector/', '');
    requests.push(path);
    switch (path) {
      case 'collection/folders/0/releases':
      case 'wants': return Response.json(fixturePage(url));
      case 'collection/fields': return Response.json({ fields: [] });
      case 'collection/folders': return Response.json({ folders: [{ id: 1, name: 'Studio', count: 4013 }] });
      case 'collection/value': return Response.json({ median: '€100.00' });
      case 'inventory': return Response.json({
        pagination: { page: 1, pages: 0, items: 0, per_page: 100 }, listings: [],
      });
      default:
        unexpected.push(path);
        throw new Error('Unexpected Discogs endpoint');
    }
  });
  const app = express();
  app.use(express.json());
  app.use(session({ secret: 'synthetic-only', resave: false, saveUninitialized: false }));
  app.use((req, _res, next) => {
    req.session.userId = userId;
    req.session.authEpoch = 0;
    req.locale = 'en';
    req.t = (key, vars) => translate('en', key, vars);
    next();
  });
  app.use('/sync', (await import('../server/routes/sync.js')).default);
  app.use('/collection', (await import('../server/routes/collection.js')).default);
  app.use('/stats', (await import('../server/routes/stats.js')).default);
  app.use('/radar', (await import('../server/routes/radar.js')).default);
  app.use('/export', (await import('../server/routes/export.js')).default);
  await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Cannot bind fixture');
  origin = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(dataDir, { recursive: true, force: true });
});

async function read(path: string, method = 'GET') {
  const started = performance.now();
  const response = await localFetch(origin + path, { method });
  const text = await response.text();
  expect(response.status, text.slice(0, 100)).toBe(200);
  if (process.env.DISCOGRAPHIC_MEASURE) {
    console.info(path, Math.round(performance.now() - started), 'ms', Buffer.byteLength(text), 'bytes');
  }
  return JSON.parse(text);
}

async function sync() {
  const started = performance.now();
  await read('/sync', 'POST');
  await vi.waitFor(async () => {
    expect(await read('/sync/status')).toMatchObject({ status: 'completed', recordsSynced: COLLECTION_SIZE });
  }, { timeout: 15_000 });
  if (process.env.DISCOGRAPHIC_MEASURE) console.info('Full sync', Math.round(performance.now() - started), 'ms');
}

it('syncs and browses a large collection and Wantlist through the real routes', async () => {
  await sync();
  await sync();
  expect(requests.filter(path => path.endsWith('releases'))).toHaveLength(2 * Math.ceil(COLLECTION_SIZE / 100));
  await read('/radar/update', 'POST');
  await vi.waitFor(async () => {
    expect(await read('/radar/status')).toMatchObject({ phase: 'completed', wantlist: { totalFetched: WANTLIST_SIZE } });
  }, { timeout: 10_000 });
  expect(requests.filter(path => path === 'wants')).toHaveLength(Math.ceil(WANTLIST_SIZE / 100));
  const first: CollectionResponse = await read('/collection?limit=100');
  expect(first.pagination).toEqual({ page: 1, limit: 100, total: COLLECTION_SIZE, totalPages: 121 });
  expect(first.releases).toHaveLength(100);
  expect(first.filters.artists).toContain('Artist 1');
  const artist: CollectionResponse = await read('/collection?artist=Artist+1&facets=0&limit=100');
  expect(artist.pagination.total).toBeGreaterThan(40);
  expect(artist.releases.every(row => row.artist === 'Artist 1')).toBe(true);
  const last: CollectionResponse = await read('/collection?limit=100&page=121&facets=0');
  expect(last).not.toHaveProperty('filters');
  expect(last.releases).toHaveLength(37);
  const byRating: CollectionResponse = await read('/collection?sortBy=rating&sortOrder=desc&limit=100');
  expect(byRating.releases.every(row => row.rating === 5)).toBe(true);
  const filtered: CollectionResponse = await read('/collection?genre=Jazz&format=Vinyl&folder=2&condition=Very%20Good%20Plus%20%28VG%2B%29');
  expect(filtered.releases.length).toBeGreaterThan(0);
  expect(filtered.releases.every(row => row.genres.includes('Jazz') && row.folder_id === 2)).toBe(true);
  expect((await read('/collection?search=100%25_')).pagination.total).toBe(1);
  const exact = await read('/collection?search=VERANO%20angela%20DSC-0&rating=0');
  expect(exact.pagination.total).toBe(1);
  expect(exact.releases[0].title).toBe('Días de verano 100%_');
  expect((await read('/collection?search=%23200008')).pagination.total).toBe(2);
  expect((await read('/collection?rating=0')).pagination.total).toBe(Math.ceil(COLLECTION_SIZE / 6));
  expect((await read('/collection?limit=100&page=999999999')).pagination.page).toBe(121);
  const wall = await read('/collection/covers?compact=1&facets=0');
  expect(wall.releases).toHaveLength(COLLECTION_SIZE);
  expect(Object.keys(wall.releases[0]).sort()).toEqual(['artist', 'cover_url', 'id', 'title']);
  const combination = 'search=Session+1&genre=Jazz&style=Fusion&decade=1950&format=Vinyl&label=Label+1';
  const combinedWall = await read('/collection/covers?compact=1&' + combination);
  expect(combinedWall.releases).toMatchObject([{ title: 'Session 1', artist: 'Artist 1' }]);
  const combined = 'search=ANGELA&genre=Electronic&style=Ambient&decade=1990&format=CD&label=Label+0';
  expect((await read('/collection/covers?compact=1&' + combined)).releases).toEqual([]);
  const single = 'search=ANGELA&genre=Electronic&style=Ambient&format=CD&label=Label+0&rating=0&folder=1&condition=__ungraded__';
  expect((await read('/collection/covers?compact=1&' + single)).releases).toMatchObject([{ id: exact.releases[0].id }]);
  expect((await read('/collection/covers?' + single)).releases).toMatchObject([{
    title: 'Días de verano 100%_', genres: ['Electronic'], release_id: 200000,
  }]);
  const csv = await localFetch(origin + '/export?search=VERANO%20angela&rating=0&type=csv');
  expect(csv.status).toBe(200);
  expect((await csv.text()).trim().split('\n')).toHaveLength(2);
  const stats: DashboardStats = await read('/stats');
  expect(stats.totals).toMatchObject({
    total_records: COLLECTION_SIZE,
    rated_records: COLLECTION_SIZE - Math.ceil(COLLECTION_SIZE / 6),
    notes_records: Math.ceil(COLLECTION_SIZE / 7),
  });
  expect(stats.ratings).toEqual([2007, 2006, 2006, 2006, 2006, 2006]);
  for (const { artist, count } of stats.artists.slice(0, 2)) {
    expect((await read('/collection?facets=0&artist=' + encodeURIComponent(artist))).pagination.total).toBe(count);
  }
  expect(stats.radar).toMatchObject({ totalWanted: WANTLIST_SIZE, alreadyOwned: Math.ceil(WANTLIST_SIZE / 2) });
  expect(stats.conditions.reduce((total, row) => total + row.count, 0)).toBe(COLLECTION_SIZE);
  const radar = await read('/radar?page=1&limit=50');
  expect(radar.summary.total).toBe(WANTLIST_SIZE);
  expect(radar.items).toHaveLength(50);
  expect(radar.pagination).toEqual({ page: 1, limit: 50, total: WANTLIST_SIZE, totalPages: 53,
    highPriority: 0, inCollection: Math.ceil(WANTLIST_SIZE / 2) });
  expect((await read('/radar?page=53&limit=50')).items).toHaveLength(3);
  expect((await read('/radar?page=1&search=VERANO%20angela')).items).toMatchObject([{ release_id: 200000 }]);
  expect((await read('/radar?page=1&search=%23200008')).items).toMatchObject([{ release_id: 200008 }]);
  expect((await read('/radar?page=1&filter=in_collection')).pagination.total).toBe(Math.ceil(WANTLIST_SIZE / 2));
  db.prepare(`UPDATE radar_releases SET local_priority = 'high', local_note = 'Edición verde',
    local_hidden = (id = 2) WHERE user_id = ? AND id IN (1, 2)`).run(userId);
  expect((await read('/radar?page=1&search=edicion&filter=everything')).pagination.total).toBe(2);
  const high = await read('/radar?page=1&search=verde%20edicion&filter=high_priority');
  expect(high.items).toMatchObject([{ id: 1 }]);
  expect(high.pagination).toMatchObject({ highPriority: 1, total: 1 });
  expect((await read('/radar?page=1&filter=hidden')).items).toMatchObject([{ id: 2 }]);
  expect((await read('/radar/9')).opportunity.collection_match.copy_count).toBe(2);
  async function saveDecision(patch: Record<string, unknown>, expectedStatus = 200) {
    const response = await localFetch(origin + '/radar/9?item=1', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ local: { priority: 'high', hidden: false, resolved: false, ...patch } }),
    });
    expect(response.status).toBe(expectedStatus);
    if (expectedStatus === 200) {
      const data = await response.json();
      expect(data.items).toHaveLength(1);
      expect(data.items[0].id).toBe(9);
    }
    return read('/radar/9');
  }
  expect((await saveDecision({ target_price: 10.42 })).local.target_price_eur).toBe(10.42);
  expect((await saveDecision({ note: 'New note', target_price: 10, keep_target_price: true })).local)
    .toMatchObject({ note: 'New note', target_price_eur: 10.42 });
  expect((await saveDecision({ target_price: false }, 400)).local.target_price_eur).toBe(10.42);
  expect((await saveDecision({ target_price: null })).local.target_price_eur).toBeNull();
  expect(unexpected).toEqual([]);
  expect(db.pragma('quick_check', { simple: true })).toBe('ok');
}, 45_000);
