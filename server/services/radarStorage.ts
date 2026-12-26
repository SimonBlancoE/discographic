import { catalogSearch } from './catalogSearch.js';
import { paginate } from './pagination.js';
import type Database from 'better-sqlite3';
import {
  MARKETPLACE_STATUS,
  normalizeRadarResponse,
  RADAR_MINIMUM_CONDITION,
  RADAR_PRIORITY,
  RADAR_SOURCE_ORIGIN,
  RADAR_SOURCE_STATUS,
  type RadarLocalDecisionUpdate,
  type RadarCollectionMatch,
  type RadarResponse,
  type RadarSourceOrigin,
} from '../../shared/contracts/radar.js';

type TableColumn = {
  name: string;
};

type RadarColumnDefinition = {
  name: string;
  sqlType: string;
};

type RadarRow = {
  id: number;
  user_id: number;
  release_id: number;
  title: string;
  artist: string;
  year: number | null;
  cover_url: string | null;
  date_added: string | null;
  local_priority: string | null;
  local_target_price_eur: number | null;
  local_minimum_condition: string | null;
  local_note: string | null;
  local_hidden: number | null;
  local_resolved: number | null;
  source_discogs: number | null;
  source_file: number | null;
  source_status: string | null;
  source_last_seen_at: string | null;
  marketplace_status: string | null;
  estimated_price: number | null;
  marketplace_last_checked_at: string | null;
  marketplace_last_unavailable_at: string | null;
  marketplace_available_again_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type RadarSummaryParams = {
  userId: number;
  missingStatus: string;
  pricedStatus: string;
  pendingStatus: string;
  failedStatus: string;
  unavailableStatus: string;
};

type RadarSummaryRow = Record<keyof RadarResponse['summary'] | 'highPriority' | 'inCollection', number>;

type StoredRadarLocalDecisionUpdate = RadarLocalDecisionUpdate & {
  userId: number;
  radarId: number;
};

type RadarAvailabilityTransition = {
  markUnavailableNow: boolean;
  markAvailableAgainNow: boolean;
  clearAvailableAgain: boolean;
};

type CollectionMatchRow = RadarCollectionMatch & {
  release_id: number;
};

const RADAR_TABLE = 'radar_releases';

const RADAR_BASE_COLUMN_DEFINITIONS: RadarColumnDefinition[] = [
  { name: 'id', sqlType: 'INTEGER PRIMARY KEY AUTOINCREMENT' },
  { name: 'user_id', sqlType: 'INTEGER NOT NULL' },
  { name: 'release_id', sqlType: 'INTEGER NOT NULL' },
  { name: 'title', sqlType: 'TEXT NOT NULL' },
  { name: 'artist', sqlType: 'TEXT NOT NULL' },
];

const RADAR_MIGRATED_COLUMN_DEFINITIONS: RadarColumnDefinition[] = [
  { name: 'year', sqlType: 'INTEGER DEFAULT NULL' },
  { name: 'cover_url', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'date_added', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'local_priority', sqlType: `TEXT NOT NULL DEFAULT '${RADAR_PRIORITY.NORMAL}'` },
  { name: 'local_target_price_eur', sqlType: 'REAL DEFAULT NULL' },
  { name: 'local_minimum_condition', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'local_note', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'local_hidden', sqlType: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'local_resolved', sqlType: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'source_discogs', sqlType: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'source_file', sqlType: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'source_status', sqlType: `TEXT NOT NULL DEFAULT '${RADAR_SOURCE_STATUS.ACTIVE}'` },
  { name: 'source_last_seen_at', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'marketplace_status', sqlType: `TEXT NOT NULL DEFAULT '${MARKETPLACE_STATUS.PENDING}'` },
  { name: 'estimated_price', sqlType: 'REAL DEFAULT NULL' },
  { name: 'marketplace_last_checked_at', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'marketplace_last_unavailable_at', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'marketplace_available_again_at', sqlType: 'TEXT DEFAULT NULL' },
  { name: 'created_at', sqlType: 'TEXT DEFAULT CURRENT_TIMESTAMP' },
  { name: 'updated_at', sqlType: 'TEXT DEFAULT CURRENT_TIMESTAMP' },
];

const RADAR_COLUMN_DEFINITIONS = [
  ...RADAR_BASE_COLUMN_DEFINITIONS,
  ...RADAR_MIGRATED_COLUMN_DEFINITIONS,
];

const RADAR_CREATE_COLUMNS = RADAR_COLUMN_DEFINITIONS
  .map(({ name, sqlType }) => `${name} ${sqlType}`)
  .join(',\n      ');

const RADAR_SELECT_COLUMNS = RADAR_COLUMN_DEFINITIONS
  .map(({ name }) => name)
  .join(',\n      ');

function hasColumn(db: Database.Database, tableName: string, columnName: string): boolean {
  return db
    .prepare<[], TableColumn>(`PRAGMA table_info(${tableName})`)
    .all()
    .some((column) => column.name === columnName);
}

function tableExists(db: Database.Database, tableName: string): boolean {
  return Boolean(
    db.prepare('SELECT name FROM sqlite_master WHERE type = ? AND name = ?').get('table', tableName),
  );
}

function addColumnIfMissing(
  db: Database.Database,
  tableName: string,
  columnName: string,
  sqlType: string,
): void {
  if (!hasColumn(db, tableName, columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${sqlType}`);
  }
}

function deriveSourceOrigin(sourceDiscogs: number | null, sourceFile: number | null): RadarSourceOrigin {
  const hasDiscogs = sourceDiscogs === 1;
  const hasFile = sourceFile === 1;

  if (hasDiscogs && hasFile) {
    return RADAR_SOURCE_ORIGIN.BOTH;
  }

  if (hasDiscogs) {
    return RADAR_SOURCE_ORIGIN.DISCOGS;
  }

  if (hasFile) {
    return RADAR_SOURCE_ORIGIN.FILE;
  }

  return RADAR_SOURCE_ORIGIN.NONE;
}

function isDefaultVisible(row: RadarRow): boolean {
  return row.local_hidden !== 1
    && row.local_resolved !== 1
    && row.source_status !== RADAR_SOURCE_STATUS.MISSING;
}

function toRadarItem(row: RadarRow, collectionMatches: ReadonlyMap<number, RadarCollectionMatch>) {
  const collectionMatch = collectionMatches.get(row.release_id) ?? null;
  const isInCollection = collectionMatch != null;
  const defaultVisible = isDefaultVisible(row);

  return {
    id: row.id,
    user_id: row.user_id,
    release_id: row.release_id,
    title: row.title,
    artist: row.artist,
    year: row.year,
    cover_url: row.cover_url,
    date_added: row.date_added,
    local: {
      priority: row.local_priority,
      target_price_eur: row.local_target_price_eur,
      minimum_condition: row.local_minimum_condition,
      note: row.local_note ?? '',
      hidden: row.local_hidden,
      resolved: row.local_resolved,
    },
    source: {
      origin: deriveSourceOrigin(row.source_discogs, row.source_file),
      status: row.source_status,
      last_seen_at: row.source_last_seen_at,
    },
    marketplace: {
      status: row.marketplace_status,
      estimated_price: row.estimated_price,
      last_checked_at: row.marketplace_last_checked_at,
    },
    timestamps: {
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
    opportunity: {
      reasons: [],
      default_visible: defaultVisible,
      is_in_collection: isInCollection,
      collection_match: collectionMatch,
    },
  };
}

function getCollectionMatches(db: Database.Database, userId: number, rows: RadarRow[]) {
  if (!rows.length || !tableExists(db, 'releases')) return new Map<number, RadarCollectionMatch>();

  const primaryReleaseOrderClause = hasColumn(db, 'releases', 'date_added')
    ? `
        CASE WHEN r2.date_added IS NULL OR r2.date_added = '' THEN 1 ELSE 0 END ASC,
        r2.date_added DESC,
        r2.id DESC
      `
    : 'r2.id DESC';

  const matches = db.prepare<[{ userId: number; ids: string }], CollectionMatchRow>(`
    SELECT
      r.release_id,
      COUNT(*) AS copy_count,
      (
        SELECT r2.id
        FROM releases r2
        WHERE r2.user_id = @userId
          AND r2.release_id = r.release_id
        ORDER BY ${primaryReleaseOrderClause}
        LIMIT 1
      ) AS primary_release_id
    FROM releases AS r
    WHERE r.user_id = @userId
      AND r.release_id IN (SELECT value FROM json_each(@ids))
    GROUP BY r.release_id
  `).all({ userId, ids: JSON.stringify(rows.map(row => row.release_id)) });

  return new Map(matches.map((row) => [
    row.release_id,
    {
      primary_release_id: row.primary_release_id,
      copy_count: row.copy_count,
    },
  ]));
}

function normalizeLegacyMarketplaceStatus(db: Database.Database): void {
  db.prepare(`
    UPDATE ${RADAR_TABLE}
    SET marketplace_status = ?
    WHERE marketplace_status = 'ready'
  `).run(MARKETPLACE_STATUS.PRICED);
}

export function getRadarAvailabilityTransition(
  previousStatus: string | null,
  nextStatus: string,
): RadarAvailabilityTransition {
  const nextUnavailable = nextStatus === MARKETPLACE_STATUS.UNAVAILABLE;
  const nextPriced = nextStatus === MARKETPLACE_STATUS.PRICED;
  const wasUnavailable = previousStatus === MARKETPLACE_STATUS.UNAVAILABLE;

  return {
    markUnavailableNow: nextUnavailable,
    markAvailableAgainNow: wasUnavailable && nextPriced,
    clearAvailableAgain: nextUnavailable,
  };
}

export function migrateRadarStorage(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${RADAR_TABLE} (
      ${RADAR_CREATE_COLUMNS}
    )
  `);

  for (const column of RADAR_MIGRATED_COLUMN_DEFINITIONS) {
    addColumnIfMissing(db, RADAR_TABLE, column.name, column.sqlType);
  }

  normalizeLegacyMarketplaceStatus(db);

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_radar_releases_user_release
    ON ${RADAR_TABLE}(user_id, release_id);

    CREATE INDEX IF NOT EXISTS idx_radar_releases_user_status
    ON ${RADAR_TABLE}(user_id, source_status, marketplace_status);
  `);
}

export function clearRadarRows(db: Database.Database, userId: number): void {
  db.prepare(`DELETE FROM ${RADAR_TABLE} WHERE user_id = ?`).run(userId);
}

export function updateRadarLocalDecision(
  db: Database.Database,
  {
    userId,
    radarId,
    priority,
    targetPriceEur,
    minimumCondition,
    note,
    hidden,
    resolved,
  }: StoredRadarLocalDecisionUpdate,
): boolean {
  const normalizedPriority = Object.values(RADAR_PRIORITY).includes(priority)
    ? priority
    : RADAR_PRIORITY.NORMAL;
  const normalizedTargetPriceEur =
    targetPriceEur == null || !Number.isFinite(targetPriceEur) ? null : Number(targetPriceEur.toFixed(2));
  const normalizedMinimumCondition = minimumCondition != null
    && Object.values(RADAR_MINIMUM_CONDITION).includes(minimumCondition)
    ? minimumCondition
    : null;
  const normalizedNote = typeof note === 'string' && note.trim() ? note.trim() : '';

  const result = db.prepare(`
    UPDATE ${RADAR_TABLE}
    SET local_priority = @priority,
        local_target_price_eur = CASE WHEN @keepTarget THEN local_target_price_eur ELSE @targetPriceEur END,
        local_minimum_condition = @minimumCondition,
        local_note = @note,
        local_hidden = @hidden,
        local_resolved = @resolved,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = @radarId AND user_id = @userId
  `).run({
    userId,
    radarId,
    priority: normalizedPriority,
    keepTarget: targetPriceEur === undefined ? 1 : 0,
    targetPriceEur: normalizedTargetPriceEur,
    minimumCondition: normalizedMinimumCondition,
    note: normalizedNote,
    hidden: hidden ? 1 : 0,
    resolved: resolved ? 1 : 0,
  });

  return result.changes > 0;
}

const ACTIVE = "local_hidden = 0 AND local_resolved = 0 AND source_status != 'missing'";
const OWNED = `EXISTS (SELECT 1 FROM releases r WHERE r.user_id = radar_releases.user_id
  AND r.release_id = radar_releases.release_id)`;

// Count decisions without materializing every release or matching copy. Only
// the visible page needs the actual links and copy counts.
export function getRadarCounts(db: Database.Database, userId: number) {
  const owned = tableExists(db, 'releases') ? OWNED : '0';
  return db.prepare<[RadarSummaryParams], RadarSummaryRow>(`
    SELECT COUNT(*) AS total,
      COUNT(*) FILTER (WHERE ${ACTIVE}) AS active,
      COUNT(*) FILTER (WHERE ${ACTIVE} AND local_priority = 'high') AS highPriority,
      COUNT(*) FILTER (WHERE ${ACTIVE} AND ${owned}) AS inCollection,
      COUNT(*) FILTER (WHERE local_hidden = 1) AS hidden,
      COUNT(*) FILTER (WHERE local_resolved = 1) AS resolved,
      COUNT(*) FILTER (WHERE source_status = @missingStatus) AS missingFromSource,
      COUNT(*) FILTER (WHERE marketplace_status = @pricedStatus) AS priced,
      COUNT(*) FILTER (WHERE marketplace_status = @pendingStatus) AS pending,
      COUNT(*) FILTER (WHERE marketplace_status = @failedStatus) AS failed,
      COUNT(*) FILTER (WHERE marketplace_status = @unavailableStatus) AS unavailable
    FROM ${RADAR_TABLE} WHERE user_id = @userId
  `).get({
    userId,
    missingStatus: RADAR_SOURCE_STATUS.MISSING,
    pricedStatus: MARKETPLACE_STATUS.PRICED,
    pendingStatus: MARKETPLACE_STATUS.PENDING,
    failedStatus: MARKETPLACE_STATUS.FAILED,
    unavailableStatus: MARKETPLACE_STATUS.UNAVAILABLE,
  })!;
}

const recent = 'julianday(COALESCE(date_added, updated_at, created_at)) DESC';
const priority = `CASE local_priority WHEN 'high' THEN 0 WHEN 'low' THEN 2 ELSE 1 END, ${recent}`;
const orderings = {
  priority,
  added: recent,
  artist: 'artist COLLATE NOCASE, title COLLATE NOCASE',
  title: 'title COLLATE NOCASE, artist COLLATE NOCASE',
  year: 'year DESC NULLS LAST',
  target: 'local_target_price_eur ASC NULLS LAST',
};
type RadarQuery = {
  page?: unknown; limit?: unknown; sort?: unknown; filter?: unknown; search?: unknown;
};

export function getRadarSnapshot(db: Database.Database, userId: number, query?: RadarQuery | number): RadarResponse {
  let where = 'WHERE user_id = ?';
  let order = `CASE WHEN ${ACTIVE} THEN 0 ELSE 1 END, ${priority}`;
  const params: (number | string)[] = [userId];
  let pagination: RadarResponse['pagination'];
  const summary = typeof query === 'number' ? undefined : getRadarCounts(db, userId);

  if (typeof query === 'number') {
    where += ' AND id = ?';
    params.push(query);
  } else if (query && summary) {
    const filters = {
      everything: '1',
      high_priority: `${ACTIVE} AND local_priority = 'high'`,
      in_collection: `${ACTIVE} AND ${OWNED}`,
      hidden: 'local_hidden = 1',
      resolved: 'local_resolved = 1',
      missing_from_source: "source_status = 'missing'",
    };
    const selected = typeof query.filter === 'string' && Object.hasOwn(filters, query.filter)
      ? filters[query.filter as keyof typeof filters] : ACTIVE;
    const search = catalogSearch(typeof query.search === 'string' ? query.search : '', 'radar');
    where += ' AND ' + [selected, ...search.clauses].join(' AND ');
    params.push(...search.params);
    order = typeof query.sort === 'string' && Object.hasOwn(orderings, query.sort)
      ? orderings[query.sort as keyof typeof orderings] : priority;
    const { total } = db.prepare<unknown[], { total: number }>(
      `SELECT COUNT(*) AS total FROM ${RADAR_TABLE} ${where}`).get(...params)!;
    pagination = { ...paginate(query, total), highPriority: summary.highPriority, inCollection: summary.inCollection };
    params.push(pagination.limit, (pagination.page - 1) * pagination.limit);
  }
  const rows = db.prepare<unknown[], RadarRow>(`
    SELECT ${RADAR_SELECT_COLUMNS} FROM ${RADAR_TABLE} ${where}
    ORDER BY ${order}, id DESC ${pagination ? 'LIMIT ? OFFSET ?' : ''}
  `).all(...params);
  const matches = getCollectionMatches(db, userId, rows);
  return normalizeRadarResponse({ items: rows.map(row => toRadarItem(row, matches)), summary, pagination });
}
