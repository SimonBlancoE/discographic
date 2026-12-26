import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { Server } from 'node:http';
import express from 'express';
import session from 'express-session';

const directory = mkdtempSync(join(tmpdir(), 'discographic-stats-'));
vi.stubEnv('DISCOGRAPHIC_DATA_DIR', directory);
const { default: db, createUser } = await import('../server/db.js');
const { default: statsRouter } = await import('../server/routes/stats.js');
const userId = createUser('collector', 'unused').id;
const otherId = createUser('other', 'unused').id;
let server: Server;
let url: string;

beforeAll(async () => {
  const app = express();
  app.use(session({ secret: 'test-only', resave: false, saveUninitialized: false }));
  app.use((req, _res, next) => {
    req.session.userId = userId;
    req.session.authEpoch = 0;
    next();
  });
  app.use('/api/stats', statsRouter);
  await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to bind test server');
  url = `http://127.0.0.1:${address.port}/api/stats`;
});

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

it('counts active Radar opportunities and collection copies only for the current collector', async () => {
  const want = db.prepare(`INSERT INTO radar_releases
    (user_id, release_id, title, artist, local_priority, local_hidden)
    VALUES (?, ?, 'Album', 'Artist', ?, ?)`);
  want.run(userId, 10, 'normal', 0);
  want.run(userId, 11, 'high', 0);
  want.run(userId, 12, 'high', 1);
  want.run(userId, 13, 'normal', 0);
  want.run(otherId, 10, 'high', 0);
  const own = db.prepare(`INSERT INTO releases
    (user_id, release_id, instance_id, title, artist, genres, labels, notes, rating, estimated_value, marketplace_status)
    VALUES (?, ?, ?, 'Album', 'Artist', '["Jazz","Jazz"]', '[{"name":"A"},{"name":"A"}]', ?, ?, ?, ?)`);
  own.run(userId, 11, 1, '[{"field_id":1,"value":"Mint (M)"},{"field_id":3,"value":"Test"}]', 5, 23.75, 'priced');
  own.run(userId, 11, 2, '[{"field_id":3,"value":"  "}]', null, 2, 'pending');
  own.run(userId, 12, 3, 'broken JSON', 0, 0, 'unavailable');
  own.run(otherId, 10, 4, '[]', 3, 400, 'priced');

  const response = await fetch(url);
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    radar: { totalWanted: 4, activeOpportunities: 3, belowTarget: 1, alreadyOwned: 1 },
    totals: {
      total_records: 3, total_value: 23.75, rated_records: 1, notes_records: 1,
      priced_records: 1, value_pending_records: 1, value_failed_records: 0, value_unavailable_records: 1,
    },
    ratings: [2, 0, 0, 0, 0, 1],
    genres: [{ name: 'Jazz', count: 3 }],
    labels: [{ name: 'A', count: 3 }],
    conditions: expect.arrayContaining([{ name: 'Mint (M)', count: 1 }, { name: '__ungraded__', count: 2 }]),
  });

  db.prepare('UPDATE releases SET rating = 4 WHERE user_id = ? AND instance_id = 2').run(userId);
  await expect((await fetch(url)).json()).resolves.toMatchObject({
    ratings: [1, 0, 0, 0, 1, 1], totals: { rated_records: 2 },
  });
});
