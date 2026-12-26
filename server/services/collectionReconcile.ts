import type Database from 'better-sqlite3';

// The caller supplies the complete, validated instance set. A single bound
// JSON array also works beyond SQLite's limit on the number of parameters.
export function pruneUnseenReleases(db: Database.Database, userId: number, instances: number[]): number[] {
  return db.prepare<[number, string], { id: number }>(`
    DELETE FROM releases WHERE user_id = ?
      AND instance_id NOT IN (SELECT value FROM json_each(?))
    RETURNING id
  `).all(userId, JSON.stringify(instances)).map(row => row.id);
}
