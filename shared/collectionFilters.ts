export const COLLECTION_FILTER_KEYS = Object.freeze([
  'search',
  'artist',
  'genre',
  'style',
  'decade',
  'format',
  'label',
  'folder',
  'condition',
  'rating',
] as const);

/** Condition filter value that selects releases whose media condition has not been graded. */
export const UNGRADED_CONDITION = '__ungraded__';

export type CollectionFilterKey = (typeof COLLECTION_FILTER_KEYS)[number];
export type CollectionFilters = Record<CollectionFilterKey, string>;
export type ActiveCollectionFilters = Partial<CollectionFilters>;
type FilterLookup = { get: (key: string) => unknown };
type FilterRecord = Partial<Record<CollectionFilterKey, unknown>>;
type CollectionFilterSource = FilterLookup | FilterRecord | null | undefined;

// Use the same Latin accent handling for search and exact artist/label suggestions.
export function foldSearchText(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC').replace(/\s+/g, ' ').trim();
}

function hasFilterLookup(source: CollectionFilterSource): source is FilterLookup {
  return Boolean(source) && typeof (source as FilterLookup).get === 'function';
}

function readFilterValue(source: CollectionFilterSource, key: CollectionFilterKey): string {
  if (!source) {
    return '';
  }

  if (hasFilterLookup(source)) {
    return String(source.get(key) ?? '').trim();
  }

  return source[key] == null ? '' : String(source[key]).trim();
}

export function createCollectionFilters(source: CollectionFilterSource = null): CollectionFilters {
  const filters = {} as CollectionFilters;

  for (const key of COLLECTION_FILTER_KEYS) {
    filters[key] = readFilterValue(source, key);
  }

  if (/^\d{3,4}s$/i.test(filters.decade)) filters.decade = filters.decade.slice(0, -1);
  if (!/^[0-5]$/.test(filters.rating)) filters.rating = '';
  return filters;
}

export function getActiveCollectionFilters(source: CollectionFilterSource = null): ActiveCollectionFilters {
  const filters = createCollectionFilters(source);
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) as ActiveCollectionFilters;
}
