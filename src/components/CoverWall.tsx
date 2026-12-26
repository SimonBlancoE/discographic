import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import FilterPanel from './FilterPanel';
import Icon from './Icon';
import LoadErrorPanel from './LoadErrorPanel';
import SearchBar from './SearchBar';
import WindowedCoverWallGrid from './WindowedCoverWallGrid';
import { addPosterHeader, downloadBlob } from '../lib/exportImage';
import { api } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import { formatNumber } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import { useToast } from '../lib/ToastContext';
import { createCollectionFilters, getActiveCollectionFilters, type CollectionFilters } from '../../shared/collectionFilters.js';
import type { WallCollectionResponse } from '../lib/types';

const QUALITY_PRESETS = {
  fast: { labelKey: 'wall.quality.fast', quality: 0.82, size: 1600 },
  balanced: { labelKey: 'wall.quality.balanced', quality: 0.9, size: 2400 },
  high: { labelKey: 'wall.quality.high', quality: 0.96, size: 3600 },
} as const;

type ExportQuality = keyof typeof QUALITY_PRESETS;
type WallProps = {
  wall: WallCollectionResponse;
  filters: CollectionFilters;
  onChange: (filters: CollectionFilters) => void;
  loading: boolean;
  error: string;
  onRetry: () => void;
};

function CoverWall({ wall, filters, onChange, loading, error, onRetry }: WallProps) {
  const { t } = useI18n();
  const toast = useToast();
  const [size, setSize] = useState(() => {
    const saved = Number(window.sessionStorage.getItem('wall-size'));
    return saved >= 84 && saved <= 200 ? saved : 120;
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showTitles, setShowTitles] = useState(() => window.sessionStorage.getItem('wall-titles') === 'true');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportQuality, setExportQuality] = useState<ExportQuality>('balanced');
  const [exporting, setExporting] = useState<'poster' | 'mat' | null>(null);
  const currentExport = useRef<AbortController | null>(null);
  const active = getActiveCollectionFilters(filters);
  const filterCount = Object.keys(active).length;
  const count = wall.releases.length;
  const missing = wall.releases.reduce((n, row) => n + (row.cover_url ? 0 : 1), 0);
  const canExport = !exporting && !loading && !error && count > 0;
  useEffect(() => () => currentExport.current?.abort(), []);

  async function handleExport(kind: 'poster' | 'mat') {
    if (!canExport) return;
    const controller = new AbortController();
    currentExport.current = controller;
    setExporting(kind);
    const poster = kind === 'poster';
    const preset = QUALITY_PRESETS[exportQuality];
    try {
      const tiles = await api.fetchTapeteBlob(poster ? preset.size : 7200, active, controller.signal, poster ? 'poster' : undefined);
      const blob = poster ? await addPosterHeader(tiles, t('wall.posterLabel'), t('wall.coverCount', { count: formatNumber(count) }), preset.quality) : tiles;
      if (controller.signal.aborted) return;
      downloadBlob(blob, `discographic-${poster ? 'wall' : 'mat'}-${new Date().toISOString().slice(0, 10)}.jpg`);
      toast.success(t(poster ? 'wall.posterDownloaded' : 'wall.tapeteDownloaded'));
    } catch (reason) {
      if (!controller.signal.aborted) toast.error(t(poster ? 'wall.posterError' : 'wall.tapeteError', {
        error: getErrorMessage(reason, t('client.tapeteError')),
      }));
    } finally {
      currentExport.current = null;
      setExporting(null);
    }
  }

  return (
    <div className="space-y-4">
      <header className="page-header">
        <div>
          <p className="page-eyebrow">{t('wall.eyebrow')}</p>
          <h1 className="page-title">{t('wall.title')}</h1>
          <p className="mt-1.5 text-sm text-slate-400">{t('wall.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="secondary-button" to={`/collection?${new URLSearchParams(active)}`}>
            <Icon name="collection" size={16} />{t('wall.back')}
          </Link>
          <button type="button" className="primary-button" aria-expanded={exportOpen} onClick={() => setExportOpen(!exportOpen)}>
            <Icon name="download" size={16} />{t('wall.download')}
          </button>
        </div>
      </header>

      {exportOpen && (
        <section className="glass-panel space-y-3 p-4">
          <p className="max-w-3xl text-sm text-slate-300">{t('wall.info')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-300">
              {t('wall.quality')}
              <select value={exportQuality} onChange={event => setExportQuality(event.target.value as ExportQuality)} className="bg-transparent">
                {Object.entries(QUALITY_PRESETS).map(([key, preset]) => (
                  <option key={key} value={key} className="bg-slate-950 text-slate-100">{t(preset.labelKey)}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => handleExport('poster')} disabled={!canExport} className="primary-button disabled:opacity-50">
              {t('wall.exportJpg')}
            </button>
            <button type="button" onClick={() => handleExport('mat')} disabled={!canExport || count === missing} className="secondary-button disabled:opacity-50">
              {t('wall.seamless')}
            </button>
          </div>
        </section>
      )}

      {exporting && (
        <div role="status" className="glass-panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="text-brand-200">{t(exporting === 'poster' ? 'wall.exporting' : 'wall.generatingTitle')}</p>
            <p className="mt-1 text-slate-400">{t('wall.cacheInfo')}</p>
          </div>
          <button type="button" className="secondary-button" onClick={() => currentExport.current?.abort()}>{t('collection.cancel')}</button>
        </div>
      )}

      <div className="glass-panel flex flex-col gap-2 p-2.5 xl:flex-row xl:items-center">
        <SearchBar value={filters.search} onChange={search => onChange({ ...filters, search })} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="secondary-button" onClick={() => setFiltersOpen(!filtersOpen)}
            aria-expanded={filtersOpen} aria-controls="wall-filters">
            <Icon name="filter" size={16} />{t('collection.filtersTitle')}{filterCount ? ` (${filterCount})` : ''}
          </button>
          <label className="flex min-w-0 items-center gap-2 text-sm text-slate-300">
            {t('wall.size')}
            <input type="range" min="84" max="200" value={size} onChange={event => {
              setSize(Number(event.target.value));
              window.sessionStorage.setItem('wall-size', event.target.value);
            }} className="w-24 accent-brand-400 sm:w-32" />
          </label>
          <label className="mr-2 flex items-center gap-2 py-1 text-sm text-slate-300">
            <input type="checkbox" checked={showTitles} onChange={event => {
              setShowTitles(event.target.checked);
              window.sessionStorage.setItem('wall-titles', String(event.target.checked));
            }} className="size-4 accent-brand-400" />
            {t('wall.showTitles')}
          </label>
        </div>
      </div>

      {filtersOpen && (
        <div id="wall-filters">
          <FilterPanel filters={filters} options={wall.filters} onChange={(key, value) => onChange({ ...filters, [key]: value })}
            onReset={() => onChange(createCollectionFilters())} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
        <span role="status">
          {loading ? t('wall.loading') : !error && t('wall.visibleCovers', { count: formatNumber(count) })}
          {!loading && !error && missing > 0 ? ` · ${t('wall.missing', { count: formatNumber(missing) })}` : ''}
        </span>
        {filterCount > 0 && <button type="button" className="text-brand-200" onClick={() => onChange(createCollectionFilters())}>{t('collection.clearFilters')}</button>}
      </div>
      <section aria-busy={loading} className={loading ? 'opacity-60' : ''}>
        {error ? <LoadErrorPanel message={error} onRetry={onRetry} /> : count ? (
          <WindowedCoverWallGrid releases={wall.releases} size={size} showTitles={showTitles} />
        ) : !loading && (
          <div className="glass-panel p-8 text-center text-slate-300">{t(filterCount ? 'collection.emptyFiltered' : 'collection.emptyBody')}</div>
        )}
      </section>
    </div>
  );
}

export default CoverWall;
