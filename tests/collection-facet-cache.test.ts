import Database from 'better-sqlite3';
import session from 'express-session';
import connectSqlite3 from 'better-sqlite3-session-store';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCollectionFilterOptions } from '../server/services/releaseFilters.js';
import { migrateCollectionFacetRevision } from '../server/services/collectionFacetRevision.js';

const facetSql = 'SELECT artist, genres, styles, formats, labels, year, notes FROM releases WHERE user_id = ?';
const databases: Database.Database[] = [];
const directories: string[] = [];

function openDatabase(filename = ':memory:') {
  let scans = 0;
  const db = new Database(filename, {
    verbose(sql) {
      if (typeof sql === 'string' && sql.startsWith(facetSql.replace('?', ''))) scans++;
    },
  });
  databases.push(db);
  db.exec(`CREATE TABLE IF NOT EXISTS releases (
    id INTEGER PRIMARY KEY, user_id INTEGER, artist TEXT, genres TEXT, styles TEXT,
    formats TEXT, labels TEXT, year INTEGER, notes TEXT
  )`);
  migrateCollectionFacetRevision(db);
  return { db, scans: () => scans };
}

function insertRelease(db: Database.Database, userId = 1, genre = 'Electronic') {
  db.prepare(`INSERT INTO releases (user_id, genres, styles, formats, labels, year, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(userId, JSON.stringify([genre]), '["Techno"]', '[{"name":"Vinyl"}]',
      '[{"name":"Warp"}]', 1994, '[{"field_id":1,"value":"Mint (M)"},{"field_id":2,"value":"Good (G)"}]');
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  for (const db of databases.splice(0)) db.close();
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('Local collection filter facet cache', () => {
  it('reuses unchanged facets across real SQLite session touches and preference writes', async () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT)');
    vi.useFakeTimers();
    const SqliteStore = connectSqlite3(session);
    const store = new SqliteStore({ client: db, expired: { clear: false } });
    const cookie = new session.Cookie();
    cookie.maxAge = 60 * 60 * 1_000;
    const storedSession = { cookie };
    await new Promise<void>((resolve, reject) => store.set('collector', storedSession,
      error => error ? reject(error) : resolve()));
    const initialChanges = db.prepare<[], { changes: number }>('SELECT total_changes() AS changes').get()!.changes;

    for (let page = 1; page <= 5; page++) {
      expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Electronic']);
      await new Promise<void>((resolve, reject) => store.touch!('collector', storedSession,
        error => error ? reject(error) : resolve()));
      db.prepare('INSERT OR REPLACE INTO settings VALUES (?, ?)').run('currency', 'EUR');
    }

    expect(db.prepare<[], { changes: number }>('SELECT total_changes() AS changes').get()!.changes)
      .toBeGreaterThan(initialChanges);
    expect(scans()).toBe(1);
  });

  it('scans unchanged collection rows once across repeated page requests', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);

    for (let page = 1; page <= 5; page++) {
      expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Electronic']);
    }

    expect(scans()).toBe(1);
  });

  it('keeps users and database instances isolated', () => {
    const first = openDatabase();
    const second = openDatabase();
    insertRelease(first.db, 1, 'Rock');
    insertRelease(first.db, 2, 'Jazz');
    insertRelease(second.db, 1, 'Classical');

    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Rock']);
    expect(getCollectionFilterOptions(first.db, 2).genres).toEqual(['Jazz']);
    expect(getCollectionFilterOptions(second.db, 1).genres).toEqual(['Classical']);
    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Rock']);
    expect(first.scans()).toBe(2);
    expect(second.scans()).toBe(1);
  });

  it('normalizes malformed stored facets without retaining invalid selector values', () => {
    const { db } = openDatabase();
    insertRelease(db);
    db.prepare('UPDATE releases SET genres = ?, styles = ?, formats = ?, labels = ?, notes = ?')
      .run('["Jazz",null,7,{}]', '{}', '[{"name":"Vinyl"},"CD",{}]', 'broken JSON', '{}');
    expect(getCollectionFilterOptions(db, 1)).toEqual({
      artists: [], genres: ['Jazz'], styles: [], formats: ['CD', 'Vinyl'], labels: [],
      decades: [1990], folders: [], conditions: [],
    });
  });

  it('invalidates the exact artist selector after a metadata correction', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    db.prepare('UPDATE releases SET artist = ?').run('Echo');
    expect(getCollectionFilterOptions(db, 1).artists).toEqual(['Echo']);
    db.prepare('UPDATE releases SET artist = ?').run('Écho');
    expect(getCollectionFilterOptions(db, 1).artists).toEqual(['Écho']);
    expect(scans()).toBe(2);
  });

  it('invalidates after inserts, detail updates, imported notes, deletes and account reset', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    getCollectionFilterOptions(db, 1);

    insertRelease(db, 1, 'Rock');
    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Electronic', 'Rock']);
    db.prepare('UPDATE releases SET genres = ?, labels = ? WHERE id = 1').run('["Jazz"]', '[{"name":"Blue Note"}]');
    expect(getCollectionFilterOptions(db, 1).labels).toEqual(['Blue Note', 'Warp']);
    db.transaction(() => {
      db.prepare('UPDATE releases SET notes = ? WHERE user_id = ?').run('[{"field_id":1,"value":"Near Mint"}]', 1);
    })();
    expect(getCollectionFilterOptions(db, 1).conditions).toEqual(['Near Mint']);
    db.prepare('DELETE FROM releases WHERE id = ? AND user_id = ?').run(2, 1);
    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Jazz']);
    db.prepare('DELETE FROM releases WHERE user_id = ?').run(1);
    expect(getCollectionFilterOptions(db, 1)).toEqual({
      artists: [], genres: [], styles: [], decades: [], formats: [], labels: [], folders: [], conditions: [],
    });
    expect(scans()).toBe(6);
  });

  it('keeps facets during ratings, price reviews and identical metadata refreshes', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    db.exec('ALTER TABLE releases ADD COLUMN rating INTEGER; ALTER TABLE releases ADD COLUMN estimated_value REAL');
    getCollectionFilterOptions(db, 1);
    db.exec('UPDATE releases SET rating = 4, estimated_value = 28; UPDATE releases SET genres = genres');
    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Electronic']);
    expect(scans()).toBe(1);
  });

  it('notices commits by another SQLite connection', () => {
    const directory = mkdtempSync(join(tmpdir(), 'discographic-facets-'));
    directories.push(directory);
    const first = openDatabase(join(directory, 'collection.sqlite'));
    const second = openDatabase(join(directory, 'collection.sqlite'));
    insertRelease(first.db);
    getCollectionFilterOptions(first.db, 1);

    second.db.prepare('UPDATE releases SET genres = ? WHERE user_id = ?').run('["Jazz"]', 1);

    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Jazz']);
    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Jazz']);
    expect(first.scans()).toBe(2);
  });

  it('ignores unrelated writes committed by another connection', () => {
    const directory = mkdtempSync(join(tmpdir(), 'discographic-facets-'));
    directories.push(directory);
    const first = openDatabase(join(directory, 'collection.sqlite'));
    const second = openDatabase(join(directory, 'collection.sqlite'));
    first.db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT)');
    insertRelease(first.db);
    getCollectionFilterOptions(first.db, 1);
    second.db.prepare('INSERT INTO settings VALUES (?, ?)').run('currency', 'EUR');
    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Electronic']);
    expect(first.scans()).toBe(1);
  });

  it('does not stamp older rows with a revision committed after reading them', () => {
    const directory = mkdtempSync(join(tmpdir(), 'discographic-facets-'));
    directories.push(directory);
    const first = openDatabase(join(directory, 'collection.sqlite'));
    const second = openDatabase(join(directory, 'collection.sqlite'));
    insertRelease(first.db);
    const prepare = first.db.prepare.bind(first.db);
    let commitAfterRead = true;
    vi.spyOn(first.db, 'prepare').mockImplementation((sql: string) => {
      const statement = prepare(sql);
      if (sql === facetSql) {
        const iterate = statement.iterate.bind(statement);
        vi.spyOn(statement, 'iterate').mockImplementation(function* (...params: unknown[]) {
          yield* iterate(...params);
          if (commitAfterRead) {
            commitAfterRead = false;
            second.db.prepare('UPDATE releases SET genres = ? WHERE user_id = ?').run('["Jazz"]', 1);
          }
        });
      }
      return statement;
    });

    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Electronic']);
    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Jazz']);
    expect(getCollectionFilterOptions(first.db, 1).genres).toEqual(['Jazz']);
    expect(first.scans()).toBe(2);
  });

  it('reads current transactional values and never retains facets from rolled back writes', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    getCollectionFilterOptions(db, 1);
    db.exec('BEGIN');
    db.prepare('UPDATE releases SET genres = ? WHERE user_id = ?').run('["Jazz"]', 1);
    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Jazz']);
    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Jazz']);
    db.exec('ROLLBACK');

    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Electronic']);
    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Electronic']);
    // The rollback also restores the SQLite revision, so the original entry
    // remains valid after the two uncached transactional reads.
    expect(scans()).toBe(3);
  });

  it('does not retain a first-ever read inside a transaction that is rolled back', () => {
    const { db, scans } = openDatabase();
    db.exec('BEGIN');
    insertRelease(db);
    expect(getCollectionFilterOptions(db, 1).genres).toEqual(['Electronic']);
    db.exec('ROLLBACK');
    expect(getCollectionFilterOptions(db, 1).genres).toEqual([]);
    expect(getCollectionFilterOptions(db, 1).genres).toEqual([]);
    expect(scans()).toBe(2);
  });

  it('keeps current caller folders and keys condition facets by media field', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    const folders = [{ id: 1, name: 'Shelf', count: 1 }];
    expect(getCollectionFilterOptions(db, 1, { folders }).folders).toEqual(folders);
    const movedFolders = [{ id: 2, name: 'Box', count: 1 }];
    expect(getCollectionFilterOptions(db, 1, { folders: movedFolders }).folders).toEqual(movedFolders);
    expect(getCollectionFilterOptions(db, 1, { mediaFieldId: 2 }).conditions).toEqual(['Good (G)']);
    expect(getCollectionFilterOptions(db, 1, { mediaFieldId: null }).conditions).toEqual([]);
    expect(getCollectionFilterOptions(db, 1).conditions).toEqual(['Mint (M)']);
    expect(scans()).toBe(3);
  });

  it('isolates every derived array from caller mutations including condition sorting', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    insertRelease(db, 1, 'Jazz');
    db.prepare('UPDATE releases SET notes = ? WHERE id = 2').run('[{"field_id":1,"value":"Good (G)"}]');
    const options = getCollectionFilterOptions(db, 1);
    options.artists.push('Injected');
    options.genres.push('Injected');
    options.styles.length = 0;
    options.formats.push('CD');
    options.labels.length = 0;
    options.decades.push(2020);
    options.conditions.sort();

    expect(getCollectionFilterOptions(db, 1)).toEqual({
      artists: [], genres: ['Electronic', 'Jazz'], styles: ['Techno'], formats: ['Vinyl'], labels: ['Warp'],
      decades: [1990], folders: [], conditions: ['Mint (M)', 'Good (G)'],
    });
    expect(scans()).toBe(1);
  });

  it('expires old facets even if no collection write occurs', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    getCollectionFilterOptions(db, 1);
    clock.mockReturnValue(2_000);
    getCollectionFilterOptions(db, 1);
    clock.mockReturnValue(1_000 + 10 * 60 * 1_000);
    getCollectionFilterOptions(db, 1);
    expect(scans()).toBe(2);
  });

  it('bounds retained users while keeping recently used facets available', () => {
    const { db, scans } = openDatabase();
    insertRelease(db);
    getCollectionFilterOptions(db, 1);
    for (let userId = 2; userId <= 256; userId++) getCollectionFilterOptions(db, userId);
    expect(scans()).toBe(256);
    getCollectionFilterOptions(db, 256);
    expect(scans()).toBe(256);
    getCollectionFilterOptions(db, 1);
    expect(scans()).toBe(257);
  });
});
