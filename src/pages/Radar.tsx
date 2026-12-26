import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import CoverImage from '../components/CoverImage';
import Icon from '../components/Icon';
import Pagination, { readPaging } from '../components/Pagination';
import SearchBar from '../components/SearchBar';
import { COLLECTION_PAGE_LIMIT } from '../lib/collectionTableState';
import {
  RADAR_PRIORITY,
  RADAR_SOURCE_STATUS,
  normalizeRadarResponse,
  normalizeRadarUpdateRunStatus,
  type RadarRelease,
  type RadarResponse,
  type RadarSyncResult,
  type RadarUpdateRunStatus,
} from '../../shared/contracts/radar.js';
import RadarWantlistImportPanel from '../components/RadarWantlistImportPanel';
import { useAuth } from '../lib/AuthContext';
import { getErrorMessage } from '../lib/errors';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import { api } from '../lib/api';
import { useListPosition } from '../hooks/useListPosition';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  collectionMatchPath,
  getRadarCollectionMatchLabelKey,
  getRadarStateLabelKeys,
} from '../lib/radarPresentation';
import type { Translate } from '../lib/types';

const RADAR_WANTLIST_IMPORT_SECTION_ID = 'radar-wantlist-fallback';
const RADAR_FILTERS = [
  { id: 'all', labelKey: 'radar.summary.active' },
  { id: 'high_priority', labelKey: 'radar.filter.highPriority' },
  { id: 'in_collection', labelKey: 'radar.filter.inCollection' },
  { id: 'hidden', labelKey: 'radar.summary.hidden' },
  { id: 'resolved', labelKey: 'radar.summary.resolved' },
  { id: 'missing_from_source', labelKey: 'radar.summary.missingFromSource' },
] as const;
type RadarFilterId = typeof RADAR_FILTERS[number]['id'] | 'everything';
const RADAR_SORTS = ['priority', 'added', 'artist', 'title', 'year', 'target'];

const RADAR_RELEASE_FIELD_LABEL_CLASS = 'text-[11px] uppercase tracking-[0.14em] text-slate-500';
const RADAR_RELEASE_FIELD_STRONG_VALUE_CLASS = 'mt-1 font-semibold text-white';
const RADAR_RELEASE_FIELD_VALUE_CLASS = 'mt-1 text-slate-200';
const UPDATE_POLL_MS = 2000;

function createEmptyRadarResponse(): RadarResponse {
  return normalizeRadarResponse({});
}

function createEmptyRadarUpdateRunStatus(): RadarUpdateRunStatus {
  return normalizeRadarUpdateRunStatus({});
}

function renderWantlistSyncResult(wantlist: RadarSyncResult, t: Translate) {
  return (
    <div className="rounded-3xl border border-emerald-300/20 bg-emerald-950/20 p-5 text-emerald-50">
      <p className="text-sm uppercase tracking-[0.14em] text-emerald-200">{t('radar.syncResultTitle')}</p>
      <p className="mt-2 text-base">{t('radar.syncResultSummary', { count: wantlist.totalFetched })}</p>
      <p className="mt-2 text-sm text-emerald-100/90">
        {t('radar.syncBreakdown', {
          added: wantlist.added,
          updated: wantlist.updated,
          reactivated: wantlist.reactivated,
          markedMissing: wantlist.markedMissing,
        })}
      </p>
    </div>
  );
}

type RadarGettingStartedProps = {
  onStartUpdate: () => void;
  onShowWantlistImport: () => void;
  updateActionDisabled: boolean;
  updateRunning: boolean;
  t: Translate;
};

function renderRadarGettingStarted({
  onStartUpdate,
  onShowWantlistImport,
  updateActionDisabled,
  updateRunning,
  t,
}: RadarGettingStartedProps) {
  return (
    <div
      data-radar-getting-started="true"
      className="rounded-3xl border border-brand-200/20 bg-brand-400/10 p-6"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.14em] text-brand-100">{t('radar.eyebrow')}</p>
          <h2 className="font-display text-3xl text-white">{t('radar.gettingStartedTitle')}</h2>
          <p className="max-w-3xl text-sm text-slate-200">{t('radar.gettingStartedBody')}</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onStartUpdate}
            disabled={updateActionDisabled}
            className="primary-button disabled:cursor-not-allowed disabled:opacity-60"
          >
            {updateRunning ? t('radar.updating') : t('radar.updateAction')}
          </button>
          <button
            type="button"
            onClick={onShowWantlistImport}
            aria-controls={RADAR_WANTLIST_IMPORT_SECTION_ID}
            className="secondary-button"
          >
            {t('radar.importAction')}
          </button>
        </div>
      </div>
    </div>
  );
}

function isActiveRadarItem(item: RadarRelease): boolean {
  return !item.local.hidden
    && !item.local.resolved
    && item.source.status !== RADAR_SOURCE_STATUS.MISSING;
}

function matchesRadarFilter(item: RadarRelease, filterId: RadarFilterId): boolean {
  switch (filterId) {
    case 'everything':
      return true;
    case 'all':
      return isActiveRadarItem(item);
    case 'high_priority':
      return isActiveRadarItem(item) && item.local.priority === RADAR_PRIORITY.HIGH;
    case 'in_collection':
      return isActiveRadarItem(item) && item.opportunity.is_in_collection;
    case 'hidden':
      return item.local.hidden;
    case 'resolved':
      return item.local.resolved;
    case 'missing_from_source':
      return item.source.status === RADAR_SOURCE_STATUS.MISSING;
  }
}

function RadarFilterPanel({ radar, selectedFilter, t, onFilterChange }: {
  radar: RadarResponse;
  selectedFilter: RadarFilterId;
  t: Translate;
  onFilterChange: (filterId: RadarFilterId) => void;
}) {
  const { pagination, summary, items } = radar;
  const counts = pagination && {
    everything: summary.total,
    all: summary.active,
    high_priority: pagination.highPriority,
    in_collection: pagination.inCollection,
    hidden: summary.hidden,
    resolved: summary.resolved,
    missing_from_source: summary.missingFromSource,
  };
  const count = (id: RadarFilterId) => counts ? counts[id] : items.filter(item => matchesRadarFilter(item, id)).length;

  return (
    <div data-radar-filter-panel="true">
      <div className="mb-2 flex flex-wrap items-baseline gap-2 sm:gap-4">
        <p className="text-xs uppercase tracking-[0.14em] text-slate-400">{t('radar.filtersTitle')}</p>
        <button type="button" className="text-sm text-brand-200 hover:text-brand-100 aria-pressed:underline"
          data-radar-filter="everything" aria-pressed={selectedFilter === 'everything'}
          onClick={() => onFilterChange('everything')}>{t('radar.showAll')}</button>
        <p className="ml-auto text-xs text-slate-400 sm:text-sm" role="status">
          {t('radar.filterCount', {
            count: formatNumber(pagination?.total ?? count(selectedFilter)),
            total: formatNumber(pagination ? summary.total : items.length),
          })}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {RADAR_FILTERS.map(({ id, labelKey }) => {
          const selected = id === selectedFilter;
          return (
            <button key={id} type="button" data-radar-filter={id} data-radar-metric={id}
              aria-pressed={selected} onClick={() => onFilterChange(id)}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition xl:flex-col-reverse xl:items-start xl:gap-1 xl:py-3 ${selected
                ? 'border-brand-300/70 bg-brand-400/15 text-brand-100'
                : 'border-white/10 bg-white/3 text-slate-300 hover:bg-white/5'}`}>
              <span className="text-xs leading-tight sm:text-sm">{t(labelKey)}</span>
              <span className="font-display text-lg font-semibold tabular-nums xl:text-2xl">{formatNumber(count(id))}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type RadarReleaseField = {
  labelKey: string;
  value: string;
  valueClassName: string;
};

function getRadarMinimumCondition(item: RadarRelease, t: Translate): string {
  return item.local.minimum_condition
    ? t(`radar.minimumCondition.${item.local.minimum_condition}`)
    : t('radar.minimumCondition.none');
}

function getRadarReleaseFields(item: RadarRelease, t: Translate): RadarReleaseField[] {
  const displayCurrency = item.display_currency || 'EUR';
  const targetPrice = item.local.target_price == null
    ? '-'
    : formatCurrency(item.local.target_price, displayCurrency);

  return [
    {
      labelKey: 'radar.targetPrice',
      value: targetPrice,
      valueClassName: RADAR_RELEASE_FIELD_STRONG_VALUE_CLASS,
    },
    {
      labelKey: 'radar.priority',
      value: t(`radar.priority.${item.local.priority}`),
      valueClassName: RADAR_RELEASE_FIELD_STRONG_VALUE_CLASS,
    },
    {
      labelKey: 'radar.minimumCondition',
      value: getRadarMinimumCondition(item, t),
      valueClassName: RADAR_RELEASE_FIELD_VALUE_CLASS,
    },
    {
      labelKey: 'radar.wantlistDate',
      value: formatDate(item.date_added),
      valueClassName: RADAR_RELEASE_FIELD_VALUE_CLASS,
    },
  ];
}

type RadarReleaseRowProps = {
  item: RadarRelease;
  t: Translate;
};

function RadarReleaseRow({
  item,
  t,
}: RadarReleaseRowProps) {
  const releaseKey = item.id ?? item.release_id ?? 0;
  const detailPath = `/radar/${releaseKey}`;
  const stateLabelKeys = getRadarStateLabelKeys(item);
  const collectionMatch = item.opportunity.collection_match;
  const releaseFields = getRadarReleaseFields(item, t);
  const location = useLocation();

  return (
    <li className="p-3 transition hover:bg-white/3 sm:p-4">
      <Link to={detailPath} state={{ search: location.search }} data-radar-detail={String(releaseKey)}
        aria-label={`${t('radar.openDetail')} · ${item.artist} - ${item.title}`}
        className="group grid min-w-0 grid-cols-[64px_1fr] gap-x-3 gap-y-3 rounded-xl text-inherit no-underline sm:grid-cols-[80px_1fr] xl:grid-cols-[80px_1.2fr_2fr] xl:items-center">
        <CoverImage src={item.cover_url} alt={`${item.artist} - ${item.title}`} loading="lazy"
          decoding="async" width={80} height={80} data-radar-cover={String(releaseKey)}
          className="size-16 rounded-xl border border-white/10 object-cover group-hover:border-brand-100/40 sm:size-20" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs text-slate-400">#{item.release_id}{item.year ? ` · ${item.year}` : ''}</p>
          <p className="wrap-anywhere font-display text-lg font-semibold leading-tight text-white group-hover:text-brand-200">{item.title}</p>
          <p className="truncate text-sm text-slate-300" title={item.artist}>{item.artist}</p>
        </div>
        <dl className="col-span-2 grid grid-cols-2 gap-2 text-sm wrap-anywhere sm:grid-cols-4 xl:col-span-1">
          {releaseFields.map(({ labelKey, value, valueClassName }) => (
            <div key={labelKey}>
              <dt className={RADAR_RELEASE_FIELD_LABEL_CLASS}>{t(labelKey)}</dt>
              <dd className={labelKey === 'radar.priority' && item.local.priority === 'high' ? 'mt-1 font-semibold text-brand-200' : valueClassName}>{value}</dd>
            </div>
          ))}
        </dl>
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 sm:pl-[92px]">
        {stateLabelKeys.map(key => <span key={key} className="rounded-full bg-brand-400/10 px-2.5 py-1 text-xs text-brand-200">{t(key)}</span>)}
        {collectionMatch?.primary_release_id != null && (
          <Link to={collectionMatchPath(item, collectionMatch)} data-radar-collection={String(releaseKey)}
            className="inline-flex items-center gap-1.5 text-sm text-brand-200 hover:text-brand-100">
            <Icon name="collection" size={14} />
            {t(getRadarCollectionMatchLabelKey(collectionMatch.copy_count), { count: collectionMatch.copy_count })}
          </Link>
        )}
        {item.local.note && <span className="min-w-0 max-w-xs truncate text-sm italic text-slate-400" title={item.local.note}>{item.local.note}</span>}
        <a href={`https://www.discogs.com/release/${item.release_id}`} target="_blank" rel="noreferrer"
          data-radar-discogs={String(releaseKey)} className="ml-auto inline-flex items-center gap-1.5 py-1 text-xs text-slate-400 hover:text-white">
          {t('radar.openDiscogs')}<Icon name="external" size={13} />
        </a>
      </div>
    </li>
  );
}

type RadarContentProps = {
  items: RadarRelease[];
  hasAnyRadarItems: boolean;
  loading: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  t: Translate;
};

function renderEmptyRadarMessage(titleKey: string, bodyKey: string, t: Translate) {
  return (
    <div className="space-y-3 rounded-3xl border border-dashed border-white/15 bg-slate-950/20 p-8">
      <h2 className="font-display text-4xl text-white">{t(titleKey)}</h2>
      <p className="max-w-2xl text-base text-slate-300">{t(bodyKey)}</p>
    </div>
  );
}

function renderRadarContent({
  items,
  hasAnyRadarItems,
  loading,
  loadFailed,
  onRetry,
  t,
}: RadarContentProps) {
  if (loading && !items.length) {
    return (
      <div className="rounded-3xl border border-white/10 bg-slate-950/30 p-8 text-center text-slate-300">
        {t('radar.loading')}
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div role="alert" className="flex flex-col items-center gap-4 rounded-3xl border border-rose-300/20 bg-rose-950/20 p-8 text-center text-rose-100">
        <p>{t('radar.loadFailed')}</p>
        <button type="button" className="secondary-button" onClick={onRetry}>
          {t('app.errorRetry')}
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    const titleKey = hasAnyRadarItems ? 'radar.filterEmptyTitle' : 'radar.emptyTitle';
    const bodyKey = hasAnyRadarItems ? 'radar.filterEmptyBody' : 'radar.emptyBody';

    return renderEmptyRadarMessage(titleKey, bodyKey, t);
  }

  return (
    <ul className="glass-panel divide-y divide-white/10 overflow-hidden">
      {items.map((item) => (
        <RadarReleaseRow key={item.id ?? item.release_id} item={item} t={t} />
      ))}
    </ul>
  );
}

function Radar() {
  const { accountUnavailable, capabilities } = useAuth();
  const { t } = useI18n();
  useDocumentTitle(t('nav.radar'));
  const importSectionRef = useRef<HTMLElement | null>(null);
  const importHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const [radar, setRadar] = useState(createEmptyRadarResponse);
  const [updateRun, setUpdateRun] = useState(createEmptyRadarUpdateRunStatus);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [updateStatusError, setUpdateStatusError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [params, setParams] = useSearchParams();
  const { page, limit } = readPaging(params);
  const search = params.get('search')?.trim() || '';
  const sort = RADAR_SORTS.find(key => key === params.get('sort')) ?? 'priority';
  const selectedFilter = params.get('filter') === 'everything' ? 'everything'
    : RADAR_FILTERS.find(row => row.id === params.get('filter'))?.id ?? 'all';
  const filteredItems = radar.pagination ? radar.items : radar.items.filter(item => matchesRadarFilter(item, selectedFilter));
  const hasWantlistSyncResult = updateRun.wantlist.totalFetched > 0;
  const hasItems = radar.pagination ? radar.summary.total > 0 : radar.items.length > 0;
  const showGettingStarted = !loading && !loadFailed && !hasItems;
  const updateActionDisabled = loading || actionBusy || updateRun.isRunning;
  const available = !accountUnavailable && capabilities.canUseRadar;
  const initialStatus = useRef<AbortController | null>(null);
  const localSnapshot = useRef(false);
  useListPosition(!loading && !loadFailed);
  const listRef = useRef<HTMLDivElement>(null);

  function changeQuery(patch: { page?: number; limit?: number; search?: string; filter?: RadarFilterId; sort?: string }) {
    const next = { search, sort, filter: selectedFilter, page: 1, limit, ...patch };
    const url = new URLSearchParams();
    if (next.search) url.set('search', next.search);
    if (next.sort !== 'priority') url.set('sort', next.sort);
    if (next.filter !== 'all') url.set('filter', next.filter);
    if (next.page > 1) url.set('page', String(next.page));
    if (next.limit !== COLLECTION_PAGE_LIMIT) url.set('limit', String(next.limit));
    setParams(url, { replace: true });
  }

  function changePage(page: number, limit: number) {
    changeQuery({ page, limit });
    listRef.current?.scrollIntoView?.({ block: 'start' });
  }

  function reload() {
    localSnapshot.current = false;
    setReloadKey(key => key + 1);
  }

  const resetAfterUpdate = useRef(false);
  resetAfterUpdate.current = selectedFilter !== 'all' || !!search || page !== 1 || limit !== COLLECTION_PAGE_LIMIT || sort !== 'priority';

  function applyRadarUpdateResult(nextStatus: RadarUpdateRunStatus) {
    setUpdateRun(nextStatus);
    if (nextStatus.wantlist.totalFetched > 0 && resetAfterUpdate.current) {
      // Navigation itself loads the first page. A second reload would race
      // the old filtered request against the newly synchronized Wantlist.
      localSnapshot.current = false;
      setParams({}, { replace: true });
    } else {
      reload();
    }
  }

  useEffect(() => {
    if (!available) {
      localSnapshot.current = false;
      setRadar(createEmptyRadarResponse());
      setLoading(false);
      return;
    }
    // Previous installations can still return the complete unpaged snapshot.
    if (localSnapshot.current) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    api.getRadar({ page, limit, search, sort, filter: selectedFilter }, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        localSnapshot.current = !result.pagination;
        setRadar(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [available, page, limit, search, sort, selectedFilter, reloadKey]);

  useEffect(() => {
    if (!available) {
      setUpdateRun(createEmptyRadarUpdateRunStatus());
      setUpdateStatusError('');
      setUpdateError('');
      return;
    }
    const controller = new AbortController();
    initialStatus.current = controller;
    api.getRadarStatus(controller.signal).then(result => {
      if (!controller.signal.aborted) setUpdateRun(result);
    }).catch(() => {
      if (!controller.signal.aborted) setUpdateStatusError(t('radar.updateStatusError'));
    });
    return () => controller.abort();
  }, [available]);

  useEffect(() => {
    if (accountUnavailable || !capabilities.canUseRadar || !updateRun.isRunning || actionBusy) {
      return;
    }

    const controller = new AbortController();
    let failures = 0;
    let timer: number | null = null;

    async function pollStatus() {
      let nextStatus: RadarUpdateRunStatus;

      try {
        nextStatus = await api.getRadarStatus(controller.signal);
      } catch {
        if (!controller.signal.aborted) {
          setUpdateStatusError(t('radar.updateStatusError'));
          if (++failures < 3) timer = window.setTimeout(pollStatus, UPDATE_POLL_MS);
        }
        return;
      }

      if (controller.signal.aborted) return;
      failures = 0;
      setUpdateStatusError('');
      if (nextStatus.isRunning) {
        setUpdateRun(nextStatus);
        timer = window.setTimeout(pollStatus, UPDATE_POLL_MS);
        return;
      }

      applyRadarUpdateResult(nextStatus);
    }

    timer = window.setTimeout(pollStatus, UPDATE_POLL_MS);

    return () => {
      controller.abort();
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, [accountUnavailable, capabilities.canUseRadar, updateRun.isRunning, actionBusy]);

  async function retryUpdateStatus() {
    setActionBusy(true);
    try {
      const current = await api.getRadarStatus();
      setUpdateStatusError('');
      if (updateRun.isRunning && !current.isRunning) applyRadarUpdateResult(current);
      else setUpdateRun(current);
    } catch {
      setUpdateStatusError(t('radar.updateStatusError'));
    } finally {
      setActionBusy(false);
    }
  }

  async function handleStartUpdate() {
    initialStatus.current?.abort();
    setActionBusy(true);
    setUpdateError('');

    try {
      const nextStatus = await api.startRadarUpdateRun();
      setUpdateStatusError('');
      if (!nextStatus.isRunning) {
        applyRadarUpdateResult(nextStatus);
      } else {
        setUpdateRun(nextStatus);
      }
    } catch (error) {
      setUpdateError(t('radar.updateError', { error: getErrorMessage(error, t('client.networkError')) }));
    } finally {
      setActionBusy(false);
    }
  }

  async function handleStopUpdate() {
    setActionBusy(true);

    try {
      const nextStatus = await api.stopRadarUpdateRun();
      setUpdateStatusError('');
      applyRadarUpdateResult(nextStatus);
    } catch {
      setUpdateStatusError(t('radar.updateStatusError'));
    } finally {
      setActionBusy(false);
    }
  }

  function showWantlistImportPanel() {
    const scrollTarget = typeof importHeadingRef.current?.scrollIntoView === 'function'
      ? importHeadingRef.current
      : importSectionRef.current;

    if (typeof scrollTarget?.scrollIntoView === 'function') {
      scrollTarget.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }

    importHeadingRef.current?.focus();
  }

  if (accountUnavailable) {
    return <div className="glass-panel p-8 text-center text-amber-100">{t('radar.accountUnavailable')}</div>;
  }

  if (!capabilities.canUseRadar) {
    return (
      <section className="glass-panel mx-auto max-w-3xl space-y-5 p-8 text-center">
        <p className="text-sm uppercase tracking-[0.14em] text-brand-200">{t('radar.eyebrow')}</p>
        <div className="space-y-3">
          <h1 className="font-display text-4xl text-white">{t('radar.blockedTitle')}</h1>
          <p className="text-base text-slate-300">{t('radar.blockedBody')}</p>
        </div>
        <div>
          <Link to="/settings" className="primary-button inline-flex items-center justify-center no-underline">
            {t('radar.openSettings')}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-3 sm:space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="page-eyebrow">Discogs</p>
          <h1 className="page-title">{t('radar.eyebrow')}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:[&>button]:flex-1 max-sm:[&>button]:px-2">
          <button
            type="button"
            onClick={showWantlistImportPanel}
            aria-controls={RADAR_WANTLIST_IMPORT_SECTION_ID}
            className="secondary-button"
          >
            {t('radar.importAction')}
          </button>
          <button
            type="button"
            onClick={handleStartUpdate}
            disabled={updateActionDisabled}
            className="primary-button disabled:cursor-not-allowed disabled:opacity-60"
          >
            {updateRun.isRunning ? t('radar.updating') : t('radar.updateAction')}
          </button>
        </div>
      </div>

      {hasWantlistSyncResult ? renderWantlistSyncResult(updateRun.wantlist, t) : null}

      {updateError ? (
        <div className="rounded-3xl border border-rose-300/20 bg-rose-950/20 p-5 text-rose-100">
          {updateError}
        </div>
      ) : null}

      {showGettingStarted
        ? renderRadarGettingStarted({
          onStartUpdate: () => void handleStartUpdate(),
          onShowWantlistImport: showWantlistImportPanel,
          updateActionDisabled,
          updateRunning: updateRun.isRunning,
          t,
        })
        : null}

      <details className={updateRun.phase === 'idle' && !updateStatusError
        ? 'text-xs text-slate-400' : 'glass-panel px-4 py-3 text-sm text-slate-300'}
        open={updateRun.isRunning || Boolean(updateStatusError) || updateRun.phase === 'failed'}>
        <summary className="cursor-pointer text-slate-400">{t('radar.updateTitle')} · <span className="text-brand-200">{t(`radar.updatePhase.${updateRun.phase}`)}</span></summary>
        <p className="mt-2">{t('radar.updateBody')}</p>
        {updateRun.message && <p className="mt-2" role="status">{updateRun.message}</p>}
        {updateRun.isRunning && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <progress className="min-w-0 flex-1 accent-brand-400" value={updateRun.progressPercent} max={100} />
            <span>{updateRun.current} / {updateRun.total}</span>
            {updateRun.canStop && <button type="button" onClick={handleStopUpdate} disabled={actionBusy}
              className="secondary-button disabled:opacity-50">{t('radar.updateStop')}</button>}
          </div>
        )}
        {updateStatusError && (
          <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-rose-100">
            {updateStatusError}
            <button type="button" onClick={retryUpdateStatus} disabled={actionBusy}
              className="secondary-button disabled:opacity-50">{t('app.errorRetry')}</button>
          </div>
        )}
      </details>

      <RadarFilterPanel radar={radar} selectedFilter={selectedFilter} t={t} onFilterChange={filter => changeQuery({ filter })} />

      {radar.pagination && (
        <div className="glass-panel flex flex-wrap items-center gap-2 p-2.5 max-sm:[&>div]:basis-full">
          <SearchBar value={search} onChange={value => changeQuery({ search: value })} placeholder={t('radar.searchPlaceholder')} />
          <label className="flex min-w-0 items-center justify-between gap-2 text-sm text-slate-400 max-sm:flex-1">
            {t('collection.sortBy')}
            <select className="min-w-0 rounded-lg bg-slate-900 p-2 text-slate-100" value={sort} onChange={event => changeQuery({ sort: event.target.value })}>
              {RADAR_SORTS.map(key => <option key={key} value={key}>{t(`radar.sort.${key}`)}</option>)}
            </select>
          </label>
          {(selectedFilter !== 'all' || search) && <button type="button" className="px-2 py-2 text-sm text-brand-200"
            onClick={() => changeQuery({ filter: 'all', search: '' })}>{t('collection.clearFilters')}</button>}
        </div>
      )}

      <div ref={listRef} aria-busy={loading} className={`scroll-mt-20 space-y-3 lg:scroll-mt-4 ${loading ? 'opacity-65' : ''}`}>
        {radar.pagination && !loadFailed && <Pagination compact pagination={radar.pagination} busy={loading} onChange={changePage} />}
        {renderRadarContent({
          items: filteredItems, hasAnyRadarItems: hasItems, loading, loadFailed, onRetry: reload, t,
        })}
        {radar.pagination && !loadFailed && <Pagination pagination={radar.pagination} busy={loading} onChange={changePage} />}
      </div>

      <RadarWantlistImportPanel
        sectionId={RADAR_WANTLIST_IMPORT_SECTION_ID}
        sectionRef={importSectionRef}
        headingRef={importHeadingRef}
        onApplied={(nextRadar) => {
          localSnapshot.current = !nextRadar.pagination;
          setParams({}, { replace: true });
          setRadar(nextRadar);
          setLoadFailed(false);
        }}
      />
    </section>
  );
}

export default Radar;
