import type Database from 'better-sqlite3';
import { MARKETPLACE_STATUS } from '../../shared/contracts/marketplace.js';

type TableColumn = {
  name: string;
};

function hasColumn(db: Database.Database, tableName: string, columnName: string): boolean {
  return db
    .prepare<[], TableColumn>(`PRAGMA table_info(${tableName})`)
    .all()
    .some((column) => column.name === columnName);
}

function clearLegacyZeroEstimatedValues(db: Database.Database): void {
  db.prepare(`
    UPDATE releases
    SET estimated_value = NULL
    WHERE estimated_value = 0
  `).run();
}

export function migrateMarketplaceStatus(db: Database.Database): void {
  const marketplaceStatusWasMissing = !hasColumn(db, 'releases', 'marketplace_status');
  if (marketplaceStatusWasMissing) {
    db.exec(
      `ALTER TABLE releases ADD COLUMN marketplace_status TEXT DEFAULT '${MARKETPLACE_STATUS.PENDING}'`
    );
  }

  if (!marketplaceStatusWasMissing) {
    db.prepare(`
      UPDATE releases
      SET marketplace_status = ?
      WHERE marketplace_status = 'ready'
    `).run(MARKETPLACE_STATUS.PRICED);
    clearLegacyZeroEstimatedValues(db);
    return;
  }

  db.prepare(`
    UPDATE releases
    SET marketplace_status = CASE
      WHEN estimated_value IS NOT NULL AND estimated_value > 0 THEN ?
      WHEN estimated_value = 0 THEN ?
      WHEN marketplace_status IS NULL OR marketplace_status = '' THEN ?
      ELSE marketplace_status
    END
  `).run(
    MARKETPLACE_STATUS.PRICED,
    MARKETPLACE_STATUS.PENDING,
    MARKETPLACE_STATUS.PENDING
  );

  clearLegacyZeroEstimatedValues(db);
}

const COMMUNITY_COLUMNS = [
  ['master_id', 'INTEGER', `COALESCE(
    NULLIF(json_extract(raw_json, '$.basic_information.master_id'), 0),
    NULLIF(json_extract(raw_json, '$.master_id'), 0)
  )`],
  ['community_have', 'INTEGER', "json_extract(raw_json, '$.community.have')"],
  ['community_want', 'INTEGER', "json_extract(raw_json, '$.community.want')"],
  ['community_rating', 'REAL', "json_extract(raw_json, '$.community.rating.average')"],
  ['community_rating_count', 'INTEGER', "json_extract(raw_json, '$.community.rating.count')"],
  ['num_for_sale', 'INTEGER', "json_extract(raw_json, '$.num_for_sale')"],
] as const;

/**
 * Adds Discogs community columns (have/want/rating, master release) and backfills them from
 * whatever `raw_json` already holds: collection items carry `basic_information.master_id`,
 * release details carry `master_id` and `community`.
 */
export function migrateCommunityColumns(db: Database.Database): void {
  const added = COMMUNITY_COLUMNS.filter(([name]) => !hasColumn(db, 'releases', name));
  for (const [name, definition] of added) {
    db.exec(`ALTER TABLE releases ADD COLUMN ${name} ${definition} DEFAULT NULL`);
  }

  if (!added.length) {
    return;
  }

  db.exec(`
    UPDATE releases
    SET ${added.map(([name, , expression]) => `${name} = ${expression}`).join(', ')}
    WHERE raw_json IS NOT NULL AND json_valid(raw_json)
  `);
}
