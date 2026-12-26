import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router';
import CollectionTable, { type SortOrder, type TableSortColumn } from '../components/CollectionTable';
import ReleaseGrid from '../components/ReleaseGrid';
import Icon from '../components/Icon';
import ColumnToggle from '../components/ColumnToggle';
import ExportButton from '../components/ExportButton';
import ImportButton from '../components/ImportButton';
import FilterPanel from '../components/FilterPanel';
import { CollectionSkeleton } from '../components/LoadingSkeletons';
import LoadErrorPanel from '../components/LoadErrorPanel';
import SearchBar from '../components/SearchBar';
import { api } from '../lib/api';
import { useAuth } from '../lib/AuthContext';
import { DEFAULT_VISIBLE, COLUMNS, type ColumnId } from '../lib/columns';
import { buildCollectionTableVisibleColumns, COLLECTION_PAGE_LIMIT } from '../lib/collectionTableState';
import { getErrorMessage } from '../lib/errors';
import { formatNumber } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import { useToast } from '../lib/ToastContext';
import Pagination, { readPaging } from '../components/Pagination';
import { useListPosition } from '../hooks/useListPosition';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { COLLECTION_FILTER_KEYS, createCollectionFilters, getActiveCollectionFilters, UNGRADED_CONDITION } from '../../shared/collectionFilters.js';
import type { CollectionFilters } from '../../shared/collectionFilters.js';
import type { CollectionRelease } from '../../shared/contracts/release.js';
import {
  COLLECTION_SAVED_VIEWS_KEY,
  MAX_COLLECTION_SAVED_VIEWS,
  type CollectionSavedView,
  normalizeCollectionSavedView,
  normalizeCollectionSavedViews
} from '../../shared/contracts/collectionViews.js';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES, type Currency } from '../../shared/currency.js';
import type { CollectionPageResponse, FilterKey, UpdateReleasePatch } from '../lib/types';

type ViewMode = 'grid' | 'table';

const VIEW_MODE_KEY = 'collection_view_mode';
const SORT_OPTIONS: Array<{ value: TableSortColumn; labelKey: string; defaultOrder: SortOrder }> = [
  { value: 'artist', labelKey: 'collection.artist', defaultOrder: 'asc' },
  { value: 'title', labelKey: 'collection.titleColumn', defaultOrder: 'asc' },
  { value: 'date_added', labelKey: 'collection.sortRecent', defaultOrder: 'desc' },
  { value: 'year', labelKey: 'collection.year', defaultOrder: 'desc' },
  { value: 'rating', labelKey: 'collection.rating', defaultOrder: 'desc' },
  { value: 'estimated_value', labelKey: 'collection.price', defaultOrder: 'desc' },
  { value: 'listing_price_eur', labelKey: 'collection.listingPrice', defaultOrder: 'desc' },
  { value: 'community_have', labelKey: 'collection.have', defaultOrder: 'desc' },
  { value: 'community_want', labelKey: 'collection.demand', defaultOrder: 'desc' },
];

function sortOption(column: string | null) {
  return SORT_OPTIONS.find(option => option.value === column) ?? SORT_OPTIONS[0];
}

type BrowseState = {
  filters: CollectionFilters;
  sortBy: TableSortColumn;
  sortOrder: SortOrder;
  page: number;
  limit: number;
};

function readBrowseState(params: URLSearchParams): BrowseState {
  const sort = sortOption(params.get('sort'));
  const order = params.get('order');
  return {
    filters: createCollectionFilters(params),
    sortBy: sort.value,
    sortOrder: order === 'desc' || order === 'asc' ? order : sort.defaultOrder,
    ...readPaging(params),
  };
}

function buildSearchParams({ filters, sortBy, sortOrder, page, limit }: BrowseState): URLSearchParams {
  const params = new URLSearchParams(getActiveCollectionFilters(filters));
  if (sortBy !== 'artist' || sortOrder !== 'asc') {
    params.set('sort', sortBy);
    params.set('order', sortOrder);
  }
  if (page > 1) params.set('page', String(page));
  if (limit !== COLLECTION_PAGE_LIMIT) params.set('limit', String(limit));
  return params;
}

const CURRENCY_LABELS = {
  EUR: 'EUR · €',
  USD: 'USD · $',
  GBP: 'GBP · £'
};

function createSavedViewId(name: string, existingViews: CollectionSavedView[]): string {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'view';
  const usedIds = new Set(existingViews.map((view) => view.id));

  if (!usedIds.has(base)) {
    return base;
  }

  let suffix = 2;
  while (usedIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function Collection() {
  const { accountUnavailable, discogsConfigured, currency, setCurrencyPreference } = useAuth();
  const { t } = useI18n();
  useDocumentTitle(t('nav.collection'));
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  // The URL is the single source of truth for navigation, shared links and saved views.
  const browse = useMemo(() => readBrowseState(searchParams), [searchParams]);
  const { filters, page, limit, sortBy, sortOrder } = browse;
  const [reloadKey, setReloadKey] = useState(0);
  const loadedFacets = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [payload, setPayload] = useState<CollectionPageResponse>({
    releases: [],
    displayCurrency: DEFAULT_CURRENCY,
    pagination: {
      page: 1,
      limit: COLLECTION_PAGE_LIMIT,
      total: 0,
      totalPages: 1,
    },
    filters: {
      genres: [],
      styles: [],
      decades: [],
      formats: [],
      labels: [],
    },
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  useListPosition(hasLoaded && !loadError);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const previousPage = useRef(page);
  const [visibleColumns, setVisibleColumns] = useState<ColumnId[]>(DEFAULT_VISIBLE);
  const [savedViews, setSavedViews] = useState<CollectionSavedView[]>([]);
  const [savedViewName, setSavedViewName] = useState('');
  const [selectedSavedViewId, setSelectedSavedViewId] = useState('');
  const saveColumnsTimer = useRef<ReturnType<typeof window.setTimeout> | null>(null);
  const [displayCurrency, setDisplayCurrency] = useState<Currency>(currency || DEFAULT_CURRENCY);

  useEffect(() => {
    setDisplayCurrency(currency || DEFAULT_CURRENCY);
  }, [currency]);

  function reload() {
    loadedFacets.current = false;
    setReloadKey(key => key + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    setLoadError('');
    api.getCollection({
      ...getActiveCollectionFilters(filters), page, limit, sortBy, sortOrder,
      currency: displayCurrency, ...(loadedFacets.current ? { facets: 0 } : {}),
    }, controller.signal).then(response => {
      if (controller.signal.aborted) return;
      if (response.filters) loadedFacets.current = true;
      setPayload(current => ({ ...response, filters: response.filters ?? current.filters }));
      setHasLoaded(true);
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(getErrorMessage(error, t('client.networkError')));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [filters, page, limit, sortBy, sortOrder, displayCurrency, reloadKey]);

  const navigate = useCallback((patch: Partial<BrowseState>) => {
    const next = buildSearchParams({ ...browse, page: 1, ...patch });
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true });
  }, [browse, searchParams, setSearchParams]);

  function changePage(page: number, limit: number) {
    navigate({ page, limit });
  }

  useEffect(() => {
    api.getPreference('collection_visible_columns').then(({ value }) => {
      if (value) {
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setVisibleColumns(COLUMNS.filter(column => parsed.includes(column.id)).map(column => column.id));
          }
        } catch {
          return;
        }
      }
    }).catch(() => {});

    api.getPreference(COLLECTION_SAVED_VIEWS_KEY).then(({ value }) => {
      setSavedViews(normalizeCollectionSavedViews(value));
    }).catch(() => {});

    api.getPreference(VIEW_MODE_KEY).then(({ value }) => {
      if (value === 'grid' || value === 'table') {
        setViewMode(value);
      }
    }).catch(() => {});
  }, []);

  // Pagination controls sit below the results; bring the new page into view instead of leaving
  // the user at the bottom of it.
  useEffect(() => {
    if (previousPage.current === page) {
      return;
    }
    previousPage.current = page;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    resultsRef.current?.scrollIntoView?.({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [page]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  function handleFilterChange(key: FilterKey, value: string) {
    navigate({ filters: { ...filters, [key]: value } });
  }

  function resetFilters() {
    navigate({ filters: createCollectionFilters() });
  }

  const handleCurrencyChange = useCallback(async (nextCurrency: Currency) => {
    setDisplayCurrency(nextCurrency);

    try {
      await setCurrencyPreference(nextCurrency);
    } catch (error) {
      setDisplayCurrency(currency);
      toast.error(t('collection.loadError', { error: getErrorMessage(error, t('client.networkError')) }));
    }
  }, [currency, setCurrencyPreference, t, toast]);

  const handleSort = useCallback((column: TableSortColumn) => {
    const nextOrder = column === sortBy
      ? (sortOrder === 'asc' ? 'desc' : 'asc') : sortOption(column).defaultOrder;
    navigate({ sortBy: column, sortOrder: nextOrder });
  }, [navigate, sortBy, sortOrder]);

  const handleViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    api.setPreference(VIEW_MODE_KEY, mode).catch(() => {});
  }, []);

  function handleColumnToggle(columnId: ColumnId) {
    const next = visibleColumns.includes(columnId)
      ? visibleColumns.filter(id => id !== columnId) : [...visibleColumns, columnId];
    setVisibleColumns(next);
    if (saveColumnsTimer.current) clearTimeout(saveColumnsTimer.current);
    saveColumnsTimer.current = setTimeout(() => {
      api.setPreference('collection_visible_columns', JSON.stringify(next)).catch(() => {});
    }, 500);

    if (COLUMNS.find(column => column.id === columnId)?.sortColumn === sortBy && !next.includes(columnId)) {
      navigate({ sortBy: 'artist', sortOrder: 'asc' });
      toast.info(t('collection.sortReset'));
    }
  }

  async function persistSavedViews(nextViews: CollectionSavedView[], successKey?: string) {
    const previousViews = savedViews;
    const normalizedViews = normalizeCollectionSavedViews(nextViews);
    setSavedViews(normalizedViews);

    try {
      await api.setPreference(COLLECTION_SAVED_VIEWS_KEY, JSON.stringify(normalizedViews));
      if (successKey) {
        toast.success(t(successKey));
      }
      return normalizedViews;
    } catch (error) {
      setSavedViews(previousViews);
      toast.error(t('collection.savedViewSaveError', { error: getErrorMessage(error, t('client.networkError')) }));
      return previousViews;
    }
  }

  async function handleSaveCurrentView() {
    const name = savedViewName.trim();
    if (!name) {
      toast.error(t('collection.savedViewNameRequired'));
      return;
    }

    const nextView = normalizeCollectionSavedView({
      id: createSavedViewId(name, savedViews),
      name,
      filters,
      sortBy,
      sortOrder,
      visibleColumns
    });

    if (!nextView) {
      toast.error(t('collection.savedViewNameRequired'));
      return;
    }

    const nextViews = [nextView, ...savedViews].slice(0, MAX_COLLECTION_SAVED_VIEWS);
    const persisted = await persistSavedViews(nextViews, 'collection.savedViewSaved');
    if (!persisted.some(view => view.id === nextView.id)) return;
    setSelectedSavedViewId(nextView.id);
    setSavedViewName('');
  }

  const handleApplySavedView = useCallback((viewId: string) => {
    const view = savedViews.find((item) => item.id === viewId);
    if (!view) {
      return;
    }

    const nextVisibleColumns = view.visibleColumns.length ? view.visibleColumns : DEFAULT_VISIBLE;
    setSelectedSavedViewId(view.id);
    setVisibleColumns(COLUMNS.filter(column => nextVisibleColumns.includes(column.id)).map(column => column.id));
    navigate({ filters: view.filters, sortBy: sortOption(view.sortBy).value, sortOrder: view.sortOrder });
  }, [navigate, savedViews]);

  async function handleDeleteSavedView() {
    if (!selectedSavedViewId) {
      return;
    }

    const nextViews = savedViews.filter((view) => view.id !== selectedSavedViewId);
    await persistSavedViews(nextViews, 'collection.savedViewDeleted');
    setSelectedSavedViewId('');
  }

  const handleUpdate = useCallback(async (release: CollectionRelease, patch: UpdateReleasePatch) => {
    const previousRequest = activeRequest.current;
    try {
      const updated = await api.updateRelease(release.id ?? '', patch);
      // A rating may change both membership and position. Refill that page
      // from SQLite, including when a navigation crossed the write.
      if (activeRequest.current !== previousRequest || loading ||
          (patch.rating !== undefined && (filters.rating || sortBy === 'rating'))) {
        setReloadKey(key => key + 1);
        return true;
      }
      setPayload(current => ({
        ...current,
        releases: current.releases.map(item => item.id !== release.id ? item : {
          ...item,
          ...(patch.rating !== undefined ? { rating: updated.rating } : {}),
          ...(patch.notes !== undefined ? { notes: updated.notes, notes_text: updated.notes_text } : {}),
        }),
      }));
      return true;
    } catch (error) {
      // A retry keeps the notes draft without fetching remote detail or prices.
      toast.error(t('collection.saveError', { error: getErrorMessage(error, t('client.networkError')) }));
      return false;
    }
  }, [filters.rating, sortBy, loading, t, toast]);

  const folderNames = useMemo(
    () => new Map((payload.filters.folders || []).map((folder) => [String(folder.id), folder.name])),
    [payload.filters.folders]
  );

  const activeChips = useMemo(() => COLLECTION_FILTER_KEYS
    .filter((key) => filters[key])
    .map((key) => {
      const value = filters[key];
      let label = value;
      if (key === 'decade') label = `${value.replace(/s$/i, '')}s`;
      if (key === 'rating') label = value === '0' ? t('collection.unrated') : '★'.repeat(Number(value));
      if (key === 'folder') label = folderNames.get(value) || value;
      if (key === 'condition') label = value === UNGRADED_CONDITION ? t('condition.ungraded') : value;
      if (key === 'search') label = `“${value}”`;
      return { key, label };
    }), [filters, folderNames, t]);

  const totalLabel = t('collection.results', { count: formatNumber(payload.pagination.total || 0) });
  const tableVisibleColumns = useMemo(
    () => buildCollectionTableVisibleColumns(visibleColumns),
    [visibleColumns]
  );
  const filterParams = new URLSearchParams(getActiveCollectionFilters(filters));
  const printParams = new URLSearchParams(filterParams);
  printParams.set('sortBy', sortBy);
  printParams.set('sortOrder', sortOrder);
  const resultCurrency = SUPPORTED_CURRENCIES.find(option => option === payload.displayCurrency) ?? displayCurrency;

  return (
    <div className="space-y-3 sm:space-y-5">
      <header className="page-header">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="page-eyebrow">{t('collection.eyebrow')}</p>
            <h1 className="page-title">{t('collection.title')}</h1>
            <p className="mt-1.5 text-sm text-slate-400" role="status">
              {loading ? t('collection.loadingResults') : loadError ? '' : totalLabel} {!loading && !loadError && activeFilterCount ? t('collection.activeFilters', { count: formatNumber(activeFilterCount) }) : null}
            </p>
          </div>
          <button type="button" className="secondary-button shrink-0 px-3 sm:hidden"
            aria-controls="collection-actions" aria-expanded={actionsOpen} onClick={() => setActionsOpen(open => !open)}>
            {t('collection.actions')} <Icon name="chevronRight" size={14} className={actionsOpen ? '-rotate-90' : 'rotate-90'} />
          </button>
        </div>
        <div id="collection-actions" className={`${actionsOpen ? 'flex' : 'hidden'} flex-wrap items-center gap-2 sm:flex`}>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/4 px-3 py-2 text-sm text-slate-200">
            <span className="text-xs uppercase tracking-[0.14em] text-slate-400">{t('collection.currency')}</span>
            <select
              value={displayCurrency}
              onChange={(event) => handleCurrencyChange(event.target.value as Currency)}
              className="bg-transparent text-sm text-slate-100"
            >
              {SUPPORTED_CURRENCIES.map((option) => (
                <option key={option} value={option} className="bg-slate-950 text-slate-100">
                  {CURRENCY_LABELS[option] || option}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => setImportOpen((open) => !open)}
            aria-expanded={importOpen}
            disabled={!discogsConfigured}
            className="secondary-button disabled:opacity-50"
          >
            <Icon name="share" size={16} className="rotate-180" />
            {t('collection.import')}
          </button>
          <ExportButton filters={{ ...filters, currency: displayCurrency, sortBy, sortOrder }} disabled={!discogsConfigured || loading || !payload.pagination.total || Boolean(loadError)} />
          <Link to={`/collection/print?${printParams.toString()}`} className="secondary-button">
            <Icon name="printer" size={16} />
            {t('collection.printCatalog')}
          </Link>
        </div>
      </header>

      {importOpen ? (
        <section className="glass-panel p-5">
          <ImportButton disabled={!discogsConfigured} onApplied={reload} />
        </section>
      ) : null}

      {accountUnavailable ? (
        <div className="glass-panel p-4 text-sm text-amber-100">
          {t('collection.accountUnavailable')}
        </div>
      ) : null}

      {!discogsConfigured && !accountUnavailable && (
        <div className="glass-panel p-4 text-sm text-slate-300">
          {t('collection.configureAccount')}
        </div>
      )}

      <div className="glass-panel z-20 flex flex-col gap-2 p-2.5 md:sticky md:top-[60px] lg:top-4 xl:flex-row xl:items-center">
        <SearchBar value={filters.search} onChange={value => handleFilterChange('search', value)} />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="collection-filters"
            className={`secondary-button max-sm:px-3 ${activeFilterCount ? 'border-brand-300/40' : ''}`}
          >
            <Icon name="filter" size={16} className="max-[380px]:hidden" />
            {t('collection.filtersTitle')}
            {activeFilterCount ? <span className="rounded-full bg-brand-400 px-1.5 text-xs font-medium text-slate-950">{activeFilterCount}</span> : null}
          </button>
          <label className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/4 px-1.5 py-2 text-sm max-sm:flex-1 sm:px-3">
            <span className="sr-only">{t('collection.sortBy')}</span>
            <select
              value={sortBy}
              onChange={(event) => handleSort(event.target.value as TableSortColumn)}
              title={t(sortOption(sortBy).labelKey)}
              className="min-w-0 bg-transparent text-ellipsis text-slate-100 max-sm:w-full"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value} className="bg-slate-950">{t(option.labelKey)}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="icon-button"
            onClick={() => handleSort(sortBy)}
            aria-label={sortOrder === 'asc' ? t('collection.sortAscending') : t('collection.sortDescending')}
            title={sortOrder === 'asc' ? t('collection.sortAscending') : t('collection.sortDescending')}
          >
            <span aria-hidden="true" className="text-base leading-none">{sortOrder === 'asc' ? '↑' : '↓'}</span>
          </button>
          <div className="segmented max-sm:basis-[calc(100%-3rem)] max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center" role="group" aria-label={t('collection.viewMode')}>
            <button type="button" aria-pressed={viewMode === 'grid'} onClick={() => handleViewMode('grid')} aria-label={t('collection.viewGrid')} title={t('collection.viewGrid')}>
              <Icon name="grid" size={16} /><span>{t('collection.viewGrid')}</span>
            </button>
            <button type="button" aria-pressed={viewMode === 'table'} onClick={() => handleViewMode('table')} aria-label={t('collection.viewTable')} title={t('collection.viewTable')}>
              <Icon name="list" size={16} /><span>{t('collection.viewTable')}</span>
            </button>
          </div>
          <Link className="icon-button" to={`/wall?${filterParams}`} aria-label={t('dashboard.openWall')} title={t('dashboard.openWall')}>
            <Icon name="wall" size={17} />
          </Link>
          {viewMode === 'table' ? <ColumnToggle visibleColumns={visibleColumns} onToggle={handleColumnToggle} /> : null}
        </div>
      </div>

      {filtersOpen ? (
        <div id="collection-filters" className="space-y-3">
          <FilterPanel
            filters={filters}
            options={payload.filters}
            onChange={handleFilterChange}
            onReset={resetFilters}
          />

          <section className="glass-panel flex flex-col gap-3 p-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-slate-400">{t('collection.savedViews')}</p>
              <p className="mt-1 text-sm text-slate-400">{t('collection.savedViewsHint')}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
              <select
                value={selectedSavedViewId}
                onChange={(event) => setSelectedSavedViewId(event.target.value)}
                aria-label={t('collection.savedViews')}
                className="field-input lg:w-56"
              >
                <option value="">{savedViews.length ? t('collection.savedViewsPlaceholder') : t('collection.savedViewsEmpty')}</option>
                {savedViews.map((view) => (
                  <option key={view.id} value={view.id} className="bg-slate-950 text-slate-100">
                    {view.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <button type="button" onClick={() => handleApplySavedView(selectedSavedViewId)} disabled={!selectedSavedViewId} className="secondary-button disabled:opacity-50">
                  {t('collection.applySavedView')}
                </button>
                <button type="button" onClick={handleDeleteSavedView} disabled={!selectedSavedViewId} className="secondary-button disabled:opacity-50">
                  {t('collection.deleteSavedView')}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  value={savedViewName}
                  onChange={(event) => setSavedViewName(event.target.value)}
                  placeholder={t('collection.savedViewName')}
                  aria-label={t('collection.savedViewName')}
                  maxLength={48}
                  className="field-input min-w-0"
                />
                <button type="button" onClick={handleSaveCurrentView} className="primary-button shrink-0">
                  {t('collection.saveSavedView')}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {activeChips.length ? (
        <div className="flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <span key={chip.key} className="filter-chip max-w-full">
              <span className="text-brand-200/70">{t(`collection.${chip.key === 'search' ? 'searchLabel' : chip.key}`)}:</span>
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                onClick={() => handleFilterChange(chip.key, '')}
                aria-label={t('collection.removeFilter', { filter: chip.label })}
              >
                <Icon name="x" size={14} />
              </button>
            </span>
          ))}
          <button type="button" onClick={resetFilters} className="text-sm text-brand-200 hover:text-brand-100">
            {t('collection.clearFilters')}
          </button>
        </div>
      ) : null}

      <div
        ref={resultsRef}
        aria-busy={loading}
        className={`scroll-mt-20 space-y-3 transition-opacity md:scroll-mt-48 lg:scroll-mt-36 xl:scroll-mt-24 ${loading && hasLoaded ? 'opacity-60' : ''}`}
      >
      {hasLoaded && !loadError && (
        <Pagination compact pagination={payload.pagination} busy={loading} onChange={changePage} />
      )}
      {/* The skeleton is for the first load only; later loads keep the current results visible. */}
      {loading && !hasLoaded ? (
        <CollectionSkeleton table={viewMode === 'table'} />
      ) : loadError && !loading ? (
        <LoadErrorPanel message={t('collection.loadError', { error: loadError })} onRetry={reload} />
      ) : !payload.releases.length ? (
        <div className="glass-panel flex flex-col items-center gap-3 p-12 text-center">
          <Icon name="disc" size={40} className="text-slate-600" />
          <p className="font-display text-xl text-white">{t('collection.emptyTitle')}</p>
          <p className="max-w-md text-sm text-slate-400">{activeFilterCount ? t('collection.emptyFiltered') : t('collection.emptyBody')}</p>
          {activeFilterCount ? <button type="button" className="secondary-button" onClick={resetFilters}>{t('collection.clearFilters')}</button> : null}
        </div>
      ) : viewMode === 'grid' ? (
        <ReleaseGrid releases={payload.releases} currency={resultCurrency} onUpdate={handleUpdate} />
      ) : (
        <CollectionTable releases={payload.releases} sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} onUpdate={handleUpdate} visibleColumns={tableVisibleColumns} currency={resultCurrency} />
      )}
      </div>

      {hasLoaded && !loadError && <Pagination pagination={payload.pagination} busy={loading} onChange={changePage} />}
    </div>
  );
}

export default Collection;
