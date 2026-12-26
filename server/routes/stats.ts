import { getCollectionBreakdown } from '../services/releaseFilters.js';
import { getRadarCounts } from '../services/radarStorage.js';
import type { ReleaseRow } from '../db.js';
import { errorMessage } from '../services/errors.js';
import express from 'express';
import db, { getCollectionFieldMap, getCollectionFolders, getSettingForUser } from '../db.js';
import { DEFAULT_CURRENCY, convertAmount, convertAmountWithRates, getExchangeSnapshot, normalizeCurrency } from '../services/exchangeRates.js';
import { getCollectionValueHistory, recordCollectionValue } from '../services/collectionValue.js';
import { getDiscogsClientForUser, requireAuth } from '../middleware/auth.js';
import { normalizeDashboardStats } from '../../shared/contracts/dashboardStats.js';
import { MARKETPLACE_STATUS } from '../../shared/contracts/marketplace.js';

type CountRow = { count: number };
type Totals = {
  totalRecords: number; pricedRecords: number; pending: number; failed: number; unavailable: number; totalValue: number;
};

const router = express.Router();

// All handlers below run after requireAuth verifies userId and the current auth epoch.
router.use(requireAuth);

const COMMUNITY_FIELDS = 'id, artist, title, year, community_have AS have, community_want AS want, community_rating AS rating';

function buildCommunitySummary(userId: number) {
  const covered = db.prepare<unknown[], CountRow>('SELECT COUNT(*) AS count FROM releases WHERE user_id = ? AND community_have IS NOT NULL').get(userId)!.count;
  const pending = db.prepare<unknown[], CountRow>('SELECT COUNT(*) AS count FROM releases WHERE user_id = ? AND community_have IS NULL').get(userId)!.count;

  return {
    covered,
    pending,
    mostWanted: db.prepare(`
      SELECT ${COMMUNITY_FIELDS} FROM releases
      WHERE user_id = ? AND community_want > 0
      ORDER BY community_want DESC, artist ASC
      LIMIT 8
    `).all(userId),
    rarest: db.prepare(`
      SELECT ${COMMUNITY_FIELDS} FROM releases
      WHERE user_id = ? AND community_have > 0
      ORDER BY community_have ASC, community_want DESC
      LIMIT 8
    `).all(userId),
    // Wanted by more people than own it: the records collectors are hunting.
    hotRatio: db.prepare(`
      SELECT ${COMMUNITY_FIELDS} FROM releases
      WHERE user_id = ? AND community_have > 0 AND community_want >= 5
      ORDER BY CAST(community_want AS REAL) / community_have DESC, community_want DESC
      LIMIT 8
    `).all(userId)
  };
}

async function buildCollectionValue(userId: number, displayCurrency: string) {
  const history = getCollectionValueHistory(db, userId);
  if (!history.length) {
    return { currency: null, history: [] };
  }

  const sourceCurrencies = [...new Set(history.map((point) => point.currency).filter(Boolean))];
  try {
    const { rates } = await getExchangeSnapshot([...sourceCurrencies, displayCurrency]);
    const convert = (amount: number | null, currency: string | null) => convertAmountWithRates(amount, currency || displayCurrency, displayCurrency, rates);
    return {
      currency: displayCurrency,
      history: history.map((point) => ({
        date: point.date,
        minimum: convert(point.minimum, point.currency),
        median: convert(point.median, point.currency),
        maximum: convert(point.maximum, point.currency)
      }))
    };
  } catch {
    // No exchange rate for the Discogs currency: show the values as Discogs reported them.
    return { currency: history[history.length - 1].currency, history };
  }
}

router.post('/collection-value', async (req, res) => {
  try {
    const snapshot = recordCollectionValue(db, req.session.userId!, await getDiscogsClientForUser(req).getCollectionValue());
    if (!snapshot) {
      return res.status(502).json({ error: req.t('backend.stats.collectionValueUnavailable') });
    }
    return res.json({ ok: true });
  } catch (error) {
    return res.status(502).json({ error: errorMessage(error) });
  }
});

router.get('/', async (req, res) => {
  try {
    const userId = req.session.userId!;
    const displayCurrency = normalizeCurrency(req.query.currency || getSettingForUser(userId, 'currency', DEFAULT_CURRENCY));
    const radar = getRadarCounts(db, userId);
    const fieldMap = getCollectionFieldMap(userId);
    const { artists, genres, labels, formats, styles, notesRecords, conditions } =
      getCollectionBreakdown(db, userId, fieldMap.mediaFieldId, fieldMap.notesFieldId);
    const totals = db.prepare<unknown[], Totals>(`
      SELECT COUNT(*) AS totalRecords,
        COUNT(*) FILTER (WHERE marketplace_status = @priced AND estimated_value > 0) AS pricedRecords,
        COUNT(*) FILTER (WHERE marketplace_status = @pending) AS pending,
        COUNT(*) FILTER (WHERE marketplace_status = @failed) AS failed,
        COUNT(*) FILTER (WHERE marketplace_status = @unavailable) AS unavailable,
        TOTAL(estimated_value) FILTER (WHERE marketplace_status = @priced AND estimated_value > 0) AS totalValue
      FROM releases WHERE user_id = @userId
    `).get({
      userId, priced: MARKETPLACE_STATUS.PRICED, pending: MARKETPLACE_STATUS.PENDING,
      failed: MARKETPLACE_STATUS.FAILED, unavailable: MARKETPLACE_STATUS.UNAVAILABLE,
    })!;
    const ratings = [0, 0, 0, 0, 0, 0];
    for (const row of db.prepare<[number], CountRow & { rating: number }>(`
      SELECT COALESCE(rating, 0) AS rating, COUNT(*) AS count
      FROM releases WHERE user_id = ? GROUP BY COALESCE(rating, 0)
    `).iterate(userId)) {
      ratings[Number.isInteger(row.rating) && row.rating >= 1 && row.rating <= 5 ? row.rating : 0] += row.count;
    }

    const decades = db.prepare(`
      SELECT printf('%ds', (CAST(year / 10 AS INTEGER) * 10)) AS name, COUNT(*) AS count
      FROM releases
      WHERE user_id = ? AND year IS NOT NULL AND year > 0
      GROUP BY CAST(year / 10 AS INTEGER)
      ORDER BY CAST(year / 10 AS INTEGER)
    `).all(userId);

    const growth = db.prepare(`
      SELECT substr(date_added, 1, 7) AS month, COUNT(*) AS count
      FROM releases
      WHERE user_id = ? AND date_added IS NOT NULL AND date_added != ''
      GROUP BY substr(date_added, 1, 7)
      ORDER BY month ASC
    `).all(userId);

    const topValue = db.prepare<unknown[], Pick<ReleaseRow, 'id' | 'release_id' | 'artist' | 'title' | 'year' | 'cover_url' | 'estimated_value'>>(`
      SELECT id, release_id, artist, title, year, cover_url, estimated_value
      FROM releases
      WHERE user_id = ? AND marketplace_status = ? AND estimated_value IS NOT NULL AND estimated_value > 0
      ORDER BY estimated_value DESC, artist ASC
      LIMIT 10
    `).all(userId, MARKETPLACE_STATUS.PRICED);

    const recentCoverIds = db.prepare(`
      SELECT id FROM releases WHERE user_id = ? AND cover_url IS NOT NULL AND cover_url != ''
      ORDER BY date_added DESC, id DESC LIMIT 3
    `).pluck().all(userId);

    const gradeOrder = (name: string) => {
      const index = fieldMap.mediaOptions.indexOf(name);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };
    const folderNames = new Map(getCollectionFolders(userId).map((folder) => [folder.id, folder.name]));
    const folders = folderNames.size
      ? db.prepare<unknown[], CountRow & { id: number | null }>(`
          SELECT folder_id AS id, COUNT(*) AS count
          FROM releases
          WHERE user_id = ?
          GROUP BY folder_id
          ORDER BY count DESC
        `).all(userId).map((row) => ({ ...row, name: (row.id == null ? undefined : folderNames.get(row.id)) || `#${row.id}` }))
      : [];

    const lastSync = db.prepare(`
      SELECT started_at, finished_at, records_synced, status
      FROM sync_log
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT 1
    `).get(userId);

    res.json(normalizeDashboardStats({
      totals: {
        total_records: totals.totalRecords,
        total_value: await convertAmount(totals.totalValue, DEFAULT_CURRENCY, displayCurrency),
        rated_records: totals.totalRecords - ratings[0],
        notes_records: notesRecords,
        priced_records: totals.pricedRecords,
        value_pending_records: totals.pending,
        value_failed_records: totals.failed,
        value_unavailable_records: totals.unavailable
      },
      ratings,
      recentCoverIds,
      genres,
      decades,
      formats,
      labels,
      styles,
      growth,
      topValue: await Promise.all(topValue.map(async (release) => ({
        ...release,
        estimated_value: await convertAmount(release.estimated_value, DEFAULT_CURRENCY, displayCurrency)
      }))),
      artists,
      radar: {
        totalWanted: radar.total, activeOpportunities: radar.active,
        belowTarget: radar.highPriority, alreadyOwned: radar.inCollection,
      },
      conditions: [...conditions].sort((a, b) => gradeOrder(a.name) - gradeOrder(b.name)),
      folders,
      community: buildCommunitySummary(userId),
      collectionValue: await buildCollectionValue(userId, displayCurrency),
      lastSync,
      displayCurrency
    }));
  } catch (error) {
    res.status(500).json({ error: errorMessage(error) });
  }
});

export default router;
