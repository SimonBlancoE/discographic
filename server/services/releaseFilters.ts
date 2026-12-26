import { catalogSearch } from './catalogSearch.js';
import type Database from 'better-sqlite3';
import { createCollectionFilters, UNGRADED_CONDITION } from '../../shared/collectionFilters.js';
import type { CollectionFilterKey } from '../../shared/collectionFilters.js';
import type { CollectionFolder } from '../../shared/contracts/collectionFields.js';
import { parseJsonArray } from './jsonStorage.js';
import { getCollectionFacetRevision } from './collectionFacetRevision.js';

// Match the exact facet value, including percent signs, quotes and underscores.
// Older imports can contain string entries or pretty-printed JSON objects.
function hasFacet(column: 'genres' | 'styles' | 'formats' | 'labels') {
  return `EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(${column}) THEN ${column} ELSE '[]' END)
    WHERE CASE type WHEN 'object' THEN json_extract(value, '$.name') WHEN 'text' THEN value END = ?)`;
}

const NOTES_ARRAY = "CASE WHEN json_valid(notes) THEN notes ELSE '[]' END";

const SORT_FIELDS = {
  artist: 'artist COLLATE NOCASE',
  title: 'title COLLATE NOCASE',
  rating: 'COALESCE(rating, 0)',
  year: 'year',
  date_added: 'date_added',
  estimated_value: 'estimated_value',
  listing_price_eur: 'listing_price_eur',
  community_want: 'community_want',
  community_have: 'community_have',
};

export function collectionOrder(query: { sortBy?: unknown; sortOrder?: unknown }) {
  const key = typeof query.sortBy === 'string' && Object.hasOwn(SORT_FIELDS, query.sortBy)
    ? query.sortBy as keyof typeof SORT_FIELDS : 'artist';
  const direction = String(query.sortOrder).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  return [
    `${SORT_FIELDS[key]} ${direction} NULLS LAST`,
    ...(key === 'artist' ? [] : [SORT_FIELDS.artist]),
    ...(key === 'title' ? [] : [SORT_FIELDS.title]),
    'id',
  ].join(', ');
}

export function buildReleaseFilterWhere({ userId, filters = {}, baseClauses = [], mediaFieldId = 1 }: {
  userId: number;
  filters?: Partial<Record<CollectionFilterKey, unknown>>;
  baseClauses?: string[];
  mediaFieldId?: number | null;
}): { clause: string; params: Array<string | number> } {
  const { search, artist, genre, style, decade, format, label, folder, condition, rating } = createCollectionFilters(filters);
  const clauses = ['user_id = ?', ...baseClauses];
  const params: Array<string | number> = [userId];

  if (search) {
    const query = catalogSearch(search, 'collection');
    clauses.push(...query.clauses);
    params.push(...query.params);
  }

  if (artist) {
    clauses.push('artist = ?');
    params.push(artist);
  }

  if (rating) {
    clauses.push('COALESCE(rating, 0) = ?');
    params.push(Number(rating));
  }

  if (genre) {
    clauses.push(hasFacet('genres'));
    params.push(genre);
  }

  if (style) {
    clauses.push(hasFacet('styles'));
    params.push(style);
  }

  if (decade) {
    const start = Number(decade.replace(/s$/i, ''));
    if (Number.isFinite(start)) {
      clauses.push('year >= ? AND year < ?');
      params.push(start, start + 10);
    }
  }

  if (format) {
    clauses.push(hasFacet('formats'));
    params.push(format);
  }

  if (label) {
    clauses.push(hasFacet('labels'));
    params.push(label);
  }

  if (folder) {
    const folderId = Number(folder);
    if (Number.isInteger(folderId)) {
      clauses.push('folder_id = ?');
      params.push(folderId);
    }
  }

  if (condition && mediaFieldId) {
    const matchesMediaField = `SELECT 1 FROM json_each(${NOTES_ARRAY}) WHERE type = 'object' AND CAST(json_extract(value, '$.field_id') AS INTEGER) = ?`;
    if (condition === UNGRADED_CONDITION) {
      clauses.push(`NOT EXISTS (${matchesMediaField} AND COALESCE(json_extract(value, '$.value'), '') != '')`);
      params.push(mediaFieldId);
    } else {
      clauses.push(`EXISTS (${matchesMediaField} AND json_extract(value, '$.value') = ?)`);
      params.push(mediaFieldId, condition);
    }
  }

  return {
    clause: `WHERE ${clauses.join(' AND ')}`,
    params
  };
}

type CollectionFacets = {
  artists: string[];
  genres: string[];
  styles: string[];
  formats: string[];
  labels: string[];
  decades: number[];
  conditions: string[];
};

type FacetRow = {
  artist: string;
  genres: unknown;
  styles: unknown;
  formats: unknown;
  labels: unknown;
  year: number | null;
  notes: unknown;
};

type FacetCacheEntry = { revision: number; expiresAt: number; data: ReturnType<typeof deriveCollectionFacets> };

// SQLite's release triggers invalidate across all writer connections without
// invalidating on session touches or settings writes. Weak keys avoid retaining
// closed databases; each live database retains at most 128 user/field variants.
const facetCache = new WeakMap<Database.Database, Map<string, FacetCacheEntry>>();
const FACET_CACHE_MAX_ENTRIES = 128;
const FACET_CACHE_TTL_MS = 5 * 60 * 1_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function facetName(value: unknown): string | null {
  const name = isRecord(value) ? value.name : value;
  return typeof name === 'string' && name ? name : null;
}

function countEntries(counts: Map<string, number>, value: unknown) {
  const values = parseJsonArray(value);
  // A copy with two labels of the same name counts once when filtering.
  const seen = values.length > 1 ? new Set<string>() : null;
  for (const entry of values) {
    const name = facetName(entry);
    if (!name || seen?.has(name)) continue;
    seen?.add(name);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
}

function ranked(counts: Map<string, number>, limit = counts.size) {
  return Array.from(counts, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}

function deriveCollectionFacets(db: Database.Database, userId: number, mediaFieldId: number | null, notesFieldId: number) {
  const releases = db.prepare<[number], FacetRow>('SELECT artist, genres, styles, formats, labels, year, notes FROM releases WHERE user_id = ?').iterate(userId);
  const artists = new Map<string, number>();
  const genres = new Map<string, number>();
  const styles = new Map<string, number>();
  const formats = new Map<string, number>();
  const labels = new Map<string, number>();
  const decades = new Set<number>();
  const conditions = new Map<string, number>();
  let notesRecords = 0;

  for (const release of releases) {
    if (release.artist) artists.set(release.artist, (artists.get(release.artist) ?? 0) + 1);
    countEntries(genres, release.genres);
    countEntries(styles, release.styles);
    countEntries(formats, release.formats);
    countEntries(labels, release.labels);
    if (release.year && release.year > 0) decades.add(Math.floor(release.year / 10) * 10);
    let grade = '';
    let hasNotes = false;
    for (const note of parseJsonArray(release.notes)) {
      if (!isRecord(note) || !note.value) continue;
      if (Number(note.field_id) === mediaFieldId && !grade) grade = String(note.value);
      if (Number(note.field_id) === notesFieldId && String(note.value).trim()) hasNotes = true;
    }
    if (hasNotes) notesRecords++;
    if (mediaFieldId) {
      const name = grade || UNGRADED_CONDITION;
      conditions.set(name, (conditions.get(name) ?? 0) + 1);
    }
  }

  const names = (counts: Map<string, number>) => [...counts.keys()].sort((a, b) => a.localeCompare(b));
  return {
    facets: {
      artists: names(artists),
      genres: names(genres),
      styles: names(styles),
      decades: [...decades].sort((a, b) => a - b),
      formats: names(formats),
      labels: names(labels),
      conditions: [...conditions.keys()].filter(name => name !== UNGRADED_CONDITION),
    },
    breakdown: {
      artists: ranked(artists, 20).map(({ name, count }) => ({ artist: name, count })),
      genres: ranked(genres, 12), styles: ranked(styles, 15), labels: ranked(labels, 20),
      formats: ranked(formats), conditions: ranked(conditions), notesRecords,
    },
  };
}

function copyFilterOptions(facets: CollectionFacets, folders: CollectionFolder[]): CollectionFacets & { folders: CollectionFolder[] } {
  return {
    artists: [...facets.artists],
    genres: [...facets.genres],
    styles: [...facets.styles],
    decades: [...facets.decades],
    formats: [...facets.formats],
    labels: [...facets.labels],
    conditions: [...facets.conditions],
    folders,
  };
}

function getFacetData(db: Database.Database, userId: number, mediaFieldId: number | null, notesFieldId: number) {
  // Never read or publish cached facets from a transaction's temporary snapshot.
  // Both its rows and revision can roll back after this read.
  if (db.inTransaction) {
    return deriveCollectionFacets(db, userId, mediaFieldId, notesFieldId);
  }

  // Stamp before reading rows: a concurrent commit after the SELECT must not
  // associate older rows with the newer revision and keep them on the next page.
  const revision = getCollectionFacetRevision(db);
  const now = Date.now();
  let entries = facetCache.get(db);
  if (!entries) {
    entries = new Map();
    facetCache.set(db, entries);
  }
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) entries.delete(key);
  }

  const key = `${userId}:${mediaFieldId}:${notesFieldId}`;
  const cached = entries.get(key);
  if (cached && cached.revision === revision) {
    entries.delete(key);
    entries.set(key, cached);
    return cached.data;
  }

  const data = deriveCollectionFacets(db, userId, mediaFieldId, notesFieldId);
  entries.delete(key);
  entries.set(key, { revision, expiresAt: now + FACET_CACHE_TTL_MS, data });
  if (entries.size > FACET_CACHE_MAX_ENTRIES) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey !== undefined) entries.delete(oldestKey);
  }
  return data;
}

export function getCollectionFilterOptions(
  db: Database.Database,
  userId: number,
  { folders = [], mediaFieldId = 1, notesFieldId = 3 }: {
    folders?: CollectionFolder[]; mediaFieldId?: number | null; notesFieldId?: number;
  } = {},
): CollectionFacets & { folders: CollectionFolder[] } {
  return copyFilterOptions(getFacetData(db, userId, mediaFieldId, notesFieldId).facets, folders);
}

export function getCollectionBreakdown(db: Database.Database, userId: number, mediaFieldId: number | null, notesFieldId: number) {
  return getFacetData(db, userId, mediaFieldId, notesFieldId).breakdown;
}
